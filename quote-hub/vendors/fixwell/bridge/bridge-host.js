// Action bridge host: answers read-action calls from allowed agent sites.
import { actions } from './bridge-actions.js';

const callable = Object.keys(actions);
let allowedOrigins = new Set();
for (const a of Object.values(actions)) {
  for (const o of a.callerOrigins || []) allowedOrigins.add(o);
}

function reply(target, origin, message) {
  target.postMessage(message, origin);
}

window.addEventListener('message', async (event) => {
  const msg = event.data;
  if (!msg || msg.bridge !== 'quotehub-bridge-v1') return;
  if (!allowedOrigins.has(event.origin)) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'error', id: msg.id,
      error: { code: 'origin_denied', message: `This vendor does not share actions with ${event.origin}.` }
    });
    return;
  }
  if (msg.type === 'hello') {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'ready', actions: callable,
      effects: Object.fromEntries(callable.map((name) => [name, actions[name].effect || 'read']))
    });
    return;
  }
  if (msg.type !== 'call') return;
  const action = actions[msg.action];
  if (!action) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id,
      ok: false, error: { code: 'unknown_action', message: `No shared action named ${msg.action}.` }
    });
    return;
  }
  try {
    const result = await action.handler(msg.args || {});
    reply(event.source, event.origin, { bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id, ok: true, result });
  } catch (err) {
    reply(event.source, event.origin, {
      bridge: 'quotehub-bridge-v1', type: 'result', id: msg.id,
      ok: false, error: { code: 'handler_failed', message: String(err && err.message || err) }
    });
  }
});

// Tell a caller that is waiting for the iframe to finish loading.
if (window.parent !== window) {
  window.parent.postMessage({ bridge: 'quotehub-bridge-v1', type: 'loaded' }, '*');
}
