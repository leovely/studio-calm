// In-browser conformance check for this agentic website.
//
// It runs the checks the MVP profile asks for (spec §3, §6) against the live
// files this site publishes, and a full negotiation with no model key. Run it at
// /spec-check.html; it changes nothing.

import { checkReferences, fetchJson, validateManifest, validateNetwork, NetworkError } from './network.js';
import { Session } from './engine.js';
import { validateArgs } from './schema.js';
import { QuoteState } from './state.js';
import { createActions } from '../site-actions.js';
import { installErrorLog } from './error-log.js';

const DEMO_REQUEST = "I'm moving into a one-bedroom flat on the 4th floor next Saturday and need movers, an end-of-lease clean and someone to mount two shelves. Budget around $700. I can pay cash and I'm flexible on dates.";

installErrorLog();

const results = [];
const log = (el, cls, text) => { el.className = `line ${cls}`; el.innerHTML = text; };

function report(name, ok, detail = '') {
  results.push({ name, ok, detail });
  const li = document.createElement('li');
  li.className = `line ${ok ? 'pass' : 'fail'}`;
  li.innerHTML = `<span class="mark">${ok ? 'PASS' : 'FAIL'}</span><span class="name"></span><span class="detail"></span>`;
  li.querySelector('.name').textContent = name;
  li.querySelector('.detail').textContent = detail;
  document.querySelector('#results').append(li);
  return ok;
}

async function expectFail(name, fn, code) {
  try {
    await fn();
    report(name, false, `it did not fail; expected ${code}`);
  } catch (err) {
    const ok = !code || err.code === code;
    report(name, ok, `${err.code || 'error'}: ${err.message}`);
  }
}

const autoUi = {
  consent: async () => true,
  confirm: async () => true,
  event: () => {},
  activity: () => {},
};

async function run() {
  const status = document.querySelector('#status');
  const started = Date.now();
  log(status, 'run', 'Reading this site\'s published files…');

  let manifest;
  let entry;
  let network;
  let links = {};
  try {
    manifest = await fetchJson('./agent-manifest.json');
    const m = validateManifest(manifest);
    report('agent-manifest.json loads and validates (networks with name, front_man, hocon)', m.ok, m.ok ? `${m.names.size} network(s)` : m.errors[0]);
    entry = manifest.networks[0];
    network = await fetchJson(new URL(entry.hocon, location.href).href);
    const n = validateNetwork(network);
    report('The network definition validates as a data-only Neuro SAN network', n.ok, n.ok ? `${n.names.size} agents` : n.errors[0]);
    report('The front agent exists in the network', network.tools.some((a) => a.name === entry.front_man), entry.front_man);
    try {
      const doc = await fetchJson('./links.json');
      links = doc.networks?.[entry.name] || {};
      report('links.json maps the symbolic peer references', Object.keys(links).length > 0, Object.keys(links).join(', '));
      const bad = Object.entries(links).filter(([, url]) => !/^https?:\/\//.test(url));
      report('Every peer binding is an absolute network URL', bad.length === 0, bad.map(([k]) => k).join(', ') || 'all absolute');
    } catch (err) {
      report('links.json maps the symbolic peer references', false, err.message);
    }
    const refs = checkReferences(network, entry.front_man, links);
    report('Every tool reference resolves (local agent, site action or peer network)', refs.ok, refs.ok ? refs.warnings.join('; ') : refs.errors[0]);
  } catch (err) {
    report('This site publishes a valid manifest and network', false, err.message);
    status.textContent = 'Stopped: the site\'s own files are broken.';
    return;
  }

  const actions = createActions(new QuoteState());
  report('Site actions declare a JSON Schema and an effect',
    Object.values(actions).every((a) => a.parameters?.type === 'object' && ['read', 'write', 'irreversible'].includes(a.effect)),
    Object.entries(actions).map(([k, v]) => `${k}:${v.effect}`).join(' '));
  const badCall = validateArgs(actions.reserve_slot.parameters, { quote_id: 5 });
  report('An action call with bad arguments is refused before it runs', !badCall.ok, badCall.errors.join('; '));

  // Each vendor site, as another site's browser sees it.
  const peers = Object.entries(links);
  for (const [symbol, url] of peers) {
    const base = url.replace(/[^/]+$/, '').replace(/\/$/, '');
    const name = url.split('/').pop();
    try {
      const pm = await fetchJson(`${base}/agent-manifest.json`);
      const exact = pm.networks.find((n) => n.name === name);
      report(`${symbol}: its own agent-manifest.json lists exactly "${name}"`, Boolean(exact), exact ? `front agent ${exact.front_man}` : pm.networks.map((n) => n.name).join(', '));
      const pn = await fetchJson(new URL(exact.hocon, `${base}/`).href);
      const v = validateNetwork(pn);
      report(`${symbol}: its published network validates`, v.ok, v.ok ? pn.tools.map((a) => a.name).join(', ') : v.errors[0]);
      const card = await fetchJson(`${base}/rate-card.json`);
      report(`${symbol}: its rate card is public and complete`, Boolean(card.rates && card.slots_by_weekday), `${card.vendor} · ${card.service} · updated ${card.updated}`);
      const bridgeHtml = await fetch(`${base}/bridge/action-bridge.html`);
      const bridgeJs = await fetch(`${base}/bridge/bridge-actions.js`);
      const js = bridgeJs.ok ? await bridgeJs.text() : '';
      const shared = ['read_rate_card', 'check_availability', 'quote_service'].filter((a) => js.includes(a));
      report(`${symbol}: its action bridge is published and shares read actions`,
        bridgeHtml.ok && bridgeJs.ok && shared.length === 3,
        `bridge ${bridgeHtml.status}, shared ${shared.join(', ')}`);
    } catch (err) {
      report(`${symbol}: its agent site is reachable`, false, err.message);
    }
  }

  // The whole network, run in this browser with no key.
  const state = new QuoteState();
  const actions2 = createActions(state);
  const session = new Session({
    manifest, entry, network, networkUrl: entry.hocon, links, actions: actions2, ui: autoUi, mode: 'scripted',
  });
  const startedRun = Date.now();
  let runResult;
  try {
    runResult = await session.runFrontAgent(DEMO_REQUEST);
    const offers = ['move', 'clean', 'repair'].map((s) => state.offers[s].length);
    report('A multi-agent run completes in the browser with no model key',
      offers.every((n) => n === 2), `offers per service: ${offers.join('/')} in ${Date.now() - startedRun} ms`);
    const counters = ['move', 'clean', 'repair'].flatMap((s) => state.offers[s]).filter((o) => o.revision > 1 && o.total < o.history[0].total);
    report('A counter-offer round lowers a price', counters.length > 0, counters.map((o) => `${o.vendor} $${o.history[0].total}→$${o.total}`).join(', '));
    report('The comparison ranks every service and totals the recommendation',
      Object.keys(runResult.ranking?.best_by_service || {}).length === 3,
      runResult.ranking?.summary || 'no ranking');
    report('Execution stayed inside its step budget', session.steps <= session.budgets.maxSteps, `${session.steps}/${session.budgets.maxSteps} steps`);
    report('The runtime reports which origins it contacted', session.origins.size === peers.length, [...session.origins].join(' '));
  } catch (err) {
    report('A multi-agent run completes in the browser with no model key', false, `${err.code || 'error'}: ${err.message}`);
  } finally {
    session.close();
  }

  // Fail-closed behaviour.
  const badSession = new Session({
    manifest, entry, network, networkUrl: entry.hocon, links, actions, ui: autoUi, mode: 'scripted',
  });
  const firstPeer = peers[0]?.[1];
  if (firstPeer) {
    const unknownUrl = `${firstPeer.replace(/[^/]+$/, '')}not_a_published_network`;
    await expectFail('An unknown network name on a vendor site fails instead of substituting one', () => badSession.loader.load(unknownUrl), 'network_not_found');
    const closed = new Session({
      manifest: { ...manifest, allowed_peers: [], peer_policy: { mode: 'closed' } }, entry, network, networkUrl: entry.hocon, links, actions, ui: autoUi, mode: 'scripted',
    });
    await expectFail('A peer origin outside allowed_peers is refused', () => closed.loader.load(firstPeer), 'peer_denied');
    closed.close();
  }
  await expectFail('A request that exceeds its step budget stops with an error', async () => {
    const tiny = new Session({ manifest, entry, network, networkUrl: entry.hocon, links, actions, ui: autoUi, mode: 'scripted', budgets: { maxSteps: 3 } });
    try { await tiny.runFrontAgent(DEMO_REQUEST); } finally { tiny.close(); }
  }, 'step_budget');
  report('An invalid network definition is rejected before any call',
    !validateNetwork({ tools: [] }).ok && !validateNetwork({ tools: [{ name: 'x' }] }).ok,
    validateNetwork({ tools: [] }).errors[0]);
  badSession.close();

  // The visitor, not the model, owns the riskier write.
  const state3 = new QuoteState();
  const actions3 = createActions(state3);
  state3.recordOffer({
    ok: true, quote_id: 'test-q1', vendor_id: 'test', vendor: 'Test Vendor', service: 'move', currency: 'USD',
    total: 100, revision: 1, rating: 4.5, availability: { status: 'available', date: '2027-01-09' }, conditions: [], breakdown: [],
  });
  const declining = new Session({
    manifest, entry, network, networkUrl: entry.hocon, links, actions: actions3,
    ui: { ...autoUi, confirm: async () => false }, mode: 'scripted',
  });
  const declined = await declining.callSiteAction('reserve_slot', { quote_id: 'test-q1', date: '2027-01-09', name: 'Test' }, declining.contextFor('hub'), null);
  report('An irreversible action waits for the visitor: declining writes nothing',
    declined.status === 'cancelled' && state3.reservations.length === 0, `${declined.status}, ${state3.reservations.length} reservation(s)`);
  const accepting = new Session({ manifest, entry, network, networkUrl: entry.hocon, links, actions: actions3, ui: autoUi, mode: 'scripted' });
  const accepted = await accepting.callSiteAction('reserve_slot', { quote_id: 'test-q1', date: '2027-01-09', name: 'Test' }, accepting.contextFor('hub'), null);
  report('Confirming the same action records a receipt with a hold code',
    accepted.status === 'succeeded' && Boolean(accepted.result?.reservation?.code), accepted.result?.reservation?.code || accepted.message || '');
  declining.close();
  accepting.close();

  const failed = results.filter((r) => !r.ok).length;
  log(status, failed ? 'fail' : 'ok',
    `${results.length - failed}/${results.length} checks passed in ${((Date.now() - started) / 1000).toFixed(1)} s. `
    + (failed ? `${failed} failed.` : 'This site conforms to the checks above.'));
}

run().catch((err) => {
  log(document.querySelector('#status'), 'fail', `The check itself stopped: ${err.message}`);
});
