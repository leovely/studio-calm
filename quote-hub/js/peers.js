// Loading another agent site's published network (spec §3.2).
//
// A peer URL is "<site base>/<network name>". The runtime reads the site's
// agent-manifest.json, selects the entry whose name matches exactly, and fetches
// the network definition the manifest points at. Nothing is substituted: an
// unknown name fails closed.

import { NetworkError, fetchJson, originAllowed, stripTrailingSlash, validateManifest, validateNetwork, checkReferences } from './network.js';
import { PeerBridge } from './bridge.js';

export function splitPeerUrl(url) {
  let u;
  try { u = new URL(url); } catch (err) { throw new NetworkError('bad_peer_url', `${url} is not a URL`); }
  const parts = u.pathname.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) throw new NetworkError('bad_peer_url', `${url} does not end in a network name`);
  const base = `${u.origin}/${parts.join('/')}${parts.length ? '' : ''}`.replace(/\/$/, '');
  return { origin: u.origin, base: base || u.origin, name, protocol: u.protocol };
}

export class PeerLoader {
  constructor({ manifest, consent, onEvent }) {
    this.manifest = manifest;
    this.consent = consent;
    this.onEvent = onEvent || (() => {});
    this.cache = new Map();
    this.bridges = new Map();
    this.consented = new Set();
  }

  async load(url, { purpose = 'ask for a quote', preview = '', label: givenLabel = '' } = {}) {
    const { origin, base, name, protocol } = splitPeerUrl(url);
    if (protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname)) {
      throw new NetworkError('insecure_peer', 'peer agent sites must use HTTPS');
    }
    const policy = originAllowed(origin, this.manifest);
    if (!policy.allowed) {
      const ownHost = typeof location !== 'undefined' && origin === location.origin;
      throw new NetworkError('peer_denied', ownHost
        ? `This page may not contact ${base}: a peer on the page's own host is bound by path, and that path is not in allowed_peers (${policy.reason}).`
        : `This page may not contact ${origin}: ${policy.reason}`);
    }
    const key = url;
    if (this.cache.has(key)) return this.cache.get(key);

    if (!this.consented.has(base)) {
      const label = givenLabel || this.manifest?.link_labels?.[name] || name;
      this.onEvent({ kind: 'consent', label: `Contacting ${label}`, detail: `${base} — ${policy.reason}` });
      const agreed = await this.consent({ origin, base, name, url, purpose, preview, label });
      if (!agreed) throw new NetworkError('consent_declined', `The visitor declined to contact ${label}.`);
      this.consented.add(base);
    }

    this.onEvent({ kind: 'peer', label: `Reading ${name}'s manifest`, detail: `${stripTrailingSlash(base)}/agent-manifest.json` });
    const manifestUrl = `${stripTrailingSlash(base)}/agent-manifest.json`;
    const manifest = await fetchJson(manifestUrl);
    const mcheck = validateManifest(manifest);
    if (!mcheck.ok) throw new NetworkError('bad_peer_manifest', `${manifestUrl} is not a valid agent manifest: ${mcheck.errors[0]}`);

    const entry = manifest.networks.find((n) => n.name === name);
    if (!entry) {
      throw new NetworkError('network_not_found',
        `${manifestUrl} publishes ${manifest.networks.map((n) => n.name).join(', ')} but not "${name}". The runtime will not substitute another network.`);
    }
    const defUrl = new URL(entry.hocon, `${stripTrailingSlash(base)}/`).href;
    this.onEvent({ kind: 'peer', label: `Fetching ${name} agent network`, detail: defUrl });
    const doc = await fetchJson(defUrl);
    const check = validateNetwork(doc);
    if (!check.ok) throw new NetworkError('bad_peer_network', `${defUrl} is not a valid network: ${check.errors[0]}`);
    const refs = checkReferences(doc, entry.front_man, {});
    if (!refs.ok) throw new NetworkError('bad_peer_network', `${defUrl} has unresolved references: ${refs.errors[0]}`);

    const peer = { origin, base: stripTrailingSlash(base), name, entry, manifest, network: doc, defUrl, manifestUrl };
    this.cache.set(key, peer);
    this.onEvent({ kind: 'peer', label: `${name}: agents ${doc.tools.map((a) => a.name).join(', ')}`, detail: `front agent ${entry.front_man}` });
    return peer;
  }

  bridgeFor(peer) {
    if (!this.bridges.has(peer.base)) this.bridges.set(peer.base, new PeerBridge(peer));
    return this.bridges.get(peer.base);
  }

  close() {
    for (const bridge of this.bridges.values()) bridge.close();
    this.bridges.clear();
  }
}
