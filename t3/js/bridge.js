// Client side of a vendor site's action bridge (spec §3.2 "a shared read runs in
// a hidden frame on the partner's site"). Calls leave through postMessage to the
// vendor's own page, and both sides check the origin they came from.

import { NetworkError, stripTrailingSlash } from './network.js';

let counter = 0;

export class PeerBridge {
  constructor(peer) {
    this.peer = peer;
    this.iframe = null;
    this.ready = false;
    this.actions = [];
    this.effects = {};
    this.pending = new Map();
    this.waiters = [];
    this.handle = this.handle.bind(this);
  }

  bridgeUrl() {
    const rel = this.peer.manifest?.actions?.bridge || './bridge/action-bridge.html';
    return new URL(rel, `${stripTrailingSlash(this.peer.base)}/`).href;
  }

  handle(event) {
    const msg = event.data;
    if (!msg || msg.bridge !== 'quotehub-bridge-v1') return;
    if (event.origin !== this.peer.origin) return;
    if (this.iframe && event.source !== this.iframe.contentWindow) return;
    if (msg.type === 'loaded' || msg.type === 'ready') {
      if (msg.type === 'ready') {
        this.actions = msg.actions || [];
        this.effects = msg.effects || {};
        this.ready = true;
      }
      this.flush();
      return;
    }
    if (msg.type === 'result') {
      const entry = this.pending.get(msg.id);
      if (!entry) return;
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new NetworkError(msg.error?.code || 'peer_action_failed', msg.error?.message || 'the vendor action failed'));
      return;
    }
    if (msg.type === 'error') {
      for (const [, entry] of this.pending) {
        clearTimeout(entry.timer);
        entry.reject(new NetworkError(msg.error?.code || 'peer_denied', msg.error?.message || 'the vendor refused the call'));
      }
      this.pending.clear();
    }
  }

  flush() {
    for (const w of this.waiters.splice(0)) w();
  }

  async connect({ timeoutMs = 12000 } = {}) {
    if (this.ready) return this;
    if (!this.iframe) {
      this.iframe = document.createElement('iframe');
      this.iframe.src = this.bridgeUrl();
      this.iframe.title = `${this.peer.name} action bridge`;
      this.iframe.dataset.bridge = this.peer.name;
      this.iframe.style.cssText = 'position:absolute;width:0;height:0;border:0;opacity:0;pointer-events:none';
      document.body.append(this.iframe);
      window.addEventListener('message', this.handle);
    }
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new NetworkError('bridge_timeout', `${this.peer.name}'s action bridge did not answer within ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
      const done = () => { clearTimeout(timer); resolve(); };
      if (this.ready) return done();
      this.waiters.push(done);
      this.iframe.addEventListener('error', () => reject(new NetworkError('bridge_failed', `could not load ${this.bridgeUrl()}`)), { once: true });
    });
    // Say hello so the bridge reports the actions it shares with us.
    try {
      this.iframe.contentWindow.postMessage(
        { bridge: 'quotehub-bridge-v1', type: 'hello' },
        this.peer.origin,
      );
    } catch (err) {
      throw new NetworkError('bridge_blocked', `the browser refused to message ${this.peer.origin}`);
    }
    return this;
  }

  async call(action, args = {}, { timeoutMs = 15000 } = {}) {
    await this.connect();
    const id = `c${++counter}`;
    const payload = { bridge: 'quotehub-bridge-v1', type: 'call', id, action, args };
    const promise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new NetworkError('peer_action_timeout', `${this.peer.name} did not answer ${action} in time; nothing was changed`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
    });
    this.iframe.contentWindow.postMessage(payload, this.peer.origin);
    return promise;
  }

  close() {
    window.removeEventListener('message', this.handle);
    if (this.iframe) this.iframe.remove();
    this.iframe = null;
    this.ready = false;
    for (const [, entry] of this.pending) clearTimeout(entry.timer);
    this.pending.clear();
  }
}
