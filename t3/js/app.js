// Boot: load the published manifest and network from this site, wire the page to
// the runtime, and run the desk.

import { checkReferences, fetchJson, validateManifest, validateNetwork, NetworkError } from './network.js';
import { Session } from './engine.js';
import { createActions } from '../site-actions.js';
import { QuoteState } from './state.js';
import { createUi } from './ui.js';
import {
  PROVIDERS, clearProfile, loadMode, loadProfile, maskKey, normaliseBase, saveMode, saveProfile,
} from './settings.js';
import { LlmClient } from './llm.js';
import { installErrorLog } from './error-log.js';

const ui = createUi();
const state = new QuoteState();
const actions = createActions(state);
const $ = (sel) => document.querySelector(sel);
let site = null;

installErrorLog();

const DEMO_REQUEST = "I'm moving into a one-bedroom flat on the 4th floor next Saturday and need movers, an end-of-lease clean and someone to mount two shelves. Budget around $700. I can pay cash and I'm flexible on dates.";

const HINTS = {
  no_key: 'Open ⚙ AI model settings to add your key, or switch to Simulation — the same network runs with no key.',
  consent_declined: 'Allow the contact on a later request and the vendor agent will run.',
  peer_denied: 'agent-manifest.json lists the origins this page may contact in allowed_peers.',
  network_not_found: "A vendor site's agent-manifest.json must list exactly the network name in the URL.",
  bridge_timeout: "The vendor's action-bridge.html did not load. Check that the bridge folder is published.",
  step_budget: 'The runtime stopped an over-budget request instead of letting it run on.',
  trust: 'Read the network definition before you trust it: it is public by design.',
};

function hintFor(err) {
  return HINTS[err?.code] || '';
}

function sessionFor() {
  const mode = loadMode();
  const profile = loadProfile();
  const session = new Session({
    manifest: site.manifest,
    entry: site.entry,
    network: site.network,
    networkUrl: site.defUrl,
    links: site.links,
    actions,
    ui,
    mode,
    llm: mode === 'llm' ? profile : null,
    onEvent: (event) => ui.event(event),
  });
  return { session, mode, profile };
}

async function boot() {
  try {
    const manifest = await fetchJson('./agent-manifest.json');
    const mcheck = validateManifest(manifest);
    if (!mcheck.ok) throw new NetworkError('bad_manifest', `agent-manifest.json is invalid: ${mcheck.errors[0]}`);

    const wanted = new URLSearchParams(location.search).get('network');
    const entry = manifest.networks.find((n) => (wanted ? n.name === wanted : true)) || manifest.networks[0];
    const defUrl = new URL(entry.hocon, location.href).href;
    const network = await fetchJson(defUrl);
    const check = validateNetwork(network);
    if (!check.ok) throw new NetworkError('bad_network', `${defUrl}: ${check.errors[0]}`);

    let links = {};
    try {
      const doc = await fetchJson('./links.json');
      links = doc.networks?.[entry.name] || {};
    } catch (err) {
      links = {};
    }
    const refs = checkReferences(network, entry.front_man, links);
    if (!refs.ok) throw new NetworkError('bad_references', refs.errors[0]);

    site = { manifest, entry, network, defUrl, links };
    $('#networkLine').textContent = `${entry.name} · front agent ${entry.front_man} · ${network.tools.length} agents · ${validateNetwork(network).names.size} names`;
    $('#vendorLinks').innerHTML = Object.entries(links)
      .map(([name, url]) => `<a class="chip" href="${url.replace(/[^/]+$/, '')}" target="_blank" rel="noopener">${escapeHtml(manifest.link_labels?.[name] || name)}</a>`)
      .join(' ');
    ui.renderComparison(null);
    ui.renderReservations(state.reservations);
    ui.renderBrief(state.brief);
    ui.setOrigins([]);
    refreshModeUi();
    ui.agentMessage(
      'Tell me what you need done at home. I will brief the specialist brokers, ask the vendors\' own agents for quotes, push back on price where you allow it, and show you the ranked comparison. Nothing is booked without your confirmation.',
      { author: 'Concierge' },
    );
  } catch (err) {
    ui.error(err.message, { code: err.code || 'boot_failed', hint: 'The page needs agent-manifest.json, the network file and links.json from its own site.' });
    ui.busy(false);
  }
}

const escapeHtml = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function send(request) {
  if (!site) return;
  const text = String(request || '').trim();
  if (!text) return;
  ui.clear();
  ui.userMessage(text);
  ui.busy(true, 'Negotiating…');
  const { session, mode, profile } = sessionFor();
  if (mode === 'llm' && !profile) {
    ui.busy(false);
    ui.error('No model key is set, so the model-driven run cannot start. Nothing was called.', { code: 'no_key', hint: HINTS.no_key });
    return;
  }
  try {
    const result = await session.runFrontAgent(text);
    ui.agentMessage(result?.text || '(no answer)', { author: 'Concierge' });
    const ranking = result?.ranking || (await session.callSiteAction('rank_offers', {}, session.contextFor('hub'), null)).result;
    ui.renderComparison(ranking);
    ui.renderBrief(state.brief);
    ui.renderReservations(state.reservations);
    ui.setOrigins([...session.origins]);
  } catch (err) {
    ui.error(err.message || 'The request stopped.', { code: err.code || 'run_failed', hint: hintFor(err) });
    ui.renderBrief(state.brief);
    ui.renderComparison(state.rank({}));
    ui.setOrigins([...session.origins]);
  } finally {
    session.close();
    ui.busy(false);
  }
}

async function reserve({ quote_id, date, name }) {
  if (!site) return;
  if (!name || !name.trim()) {
    ui.error('Type your name for the hold first — the page needs it for the reservation.', { code: 'missing_name' });
    return;
  }
  const { session } = sessionFor();
  try {
    const out = await session.callSiteAction('reserve_slot', { quote_id, date, name }, session.contextFor('hub'), null);
    if (out.status === 'succeeded' && out.result?.ok) {
      ui.agentMessage(`Held: ${out.result.reservation.code} — ${out.result.reservation.vendor}, ${out.result.reservation.date}, $${out.result.reservation.total}. Demo hold only; nothing was paid.`, { author: 'Desk' });
    } else if (out.status === 'cancelled') {
      ui.agentMessage('No hold was placed; you cancelled the confirmation.', { author: 'Desk' });
    } else {
      ui.error(out.result?.reason || out.message || 'The hold did not go through.', { code: out.status });
    }
    ui.renderReservations(state.reservations);
  } finally {
    session.close();
  }
}

ui.onReserve = reserve;

// ------------------------------------------------------------------ settings UI

function refreshModeUi() {
  const mode = loadMode();
  const profile = loadProfile();
  const badge = $('#modeBadge');
  badge.textContent = mode === 'llm' && profile ? `Model: ${profile.model}` : 'Simulation';
  badge.className = `badge ${mode === 'llm' && profile ? 'badge-llm' : 'badge-sim'}`;
  $('#modeHint').textContent = mode === 'llm' && profile
    ? `Running on your key via ${profile.baseUrl} · ${maskKey(profile.apiKey)}`
    : 'Deterministic planner, no model calls, no key needed.';
}

function openSettings() {
  const profile = loadProfile();
  const mode = loadMode();
  const select = $('#providerSelect');
  select.innerHTML = PROVIDERS.map((p) => `<option value="${p.id}">${escapeHtml(p.label)}</option>`).join('');
  const providerId = profile?.providerId || 'otari';
  select.value = PROVIDERS.some((p) => p.id === providerId) ? providerId : 'custom';
  $('#baseUrl').value = profile?.baseUrl || PROVIDERS.find((p) => p.id === select.value)?.baseUrl || '';
  $('#modelName').value = profile?.model || PROVIDERS.find((p) => p.id === select.value)?.model || '';
  $('#apiKey').value = '';
  $('#apiKey').placeholder = profile ? `saved: ${maskKey(profile.apiKey)} (leave blank to keep)` : 'sk-…';
  $('#modeSim').checked = mode !== 'llm';
  $('#modeLlm').checked = mode === 'llm';
  $('#settingsStatus').textContent = '';
  $('#settingsDialog').showModal();
}

async function testConnection() {
  const status = $('#settingsStatus');
  const profile = loadProfile();
  const baseUrl = normaliseBase($('#baseUrl').value);
  const model = $('#modelName').value.trim();
  const apiKey = $('#apiKey').value.trim() || profile?.apiKey;
  if (!baseUrl || !model || !apiKey) { status.textContent = 'Router URL, model and key are all needed to test.'; return; }
  status.textContent = 'Testing…';
  try {
    const client = new LlmClient({ baseUrl, model, apiKey });
    const reply = await client.chat({ messages: [{ role: 'user', content: 'Reply with the single word ready.' }], timeoutMs: 20000 });
    status.textContent = `OK — ${model} answered: "${(reply.content || '').slice(0, 60)}"`;
  } catch (err) {
    status.textContent = `Failed: ${err.message}`;
  }
}

const settingsForm = $('#settingsForm');
settingsForm?.addEventListener('submit', (event) => {
  event.preventDefault();
  const status = $('#settingsStatus');
  try {
    const existing = loadProfile();
    const apiKey = $('#apiKey').value.trim() || existing?.apiKey;
    const profile = saveProfile({
      providerId: $('#providerSelect').value,
      baseUrl: $('#baseUrl').value,
      model: $('#modelName').value,
      apiKey,
    });
    saveMode($('#modeLlm').checked ? 'llm' : 'scripted');
    refreshModeUi();
    status.textContent = `Saved for this browser only. Key: ${maskKey(profile.apiKey)}.`;
    setTimeout(() => $('#settingsDialog').close(), 600);
  } catch (err) {
    status.textContent = err.message;
  }
});

$('#modeSim')?.addEventListener('change', () => { saveMode('scripted'); refreshModeUi(); });
$('#modeLlm')?.addEventListener('change', () => { saveMode('llm'); refreshModeUi(); });
$('#providerSelect')?.addEventListener('change', () => {
  const provider = PROVIDERS.find((p) => p.id === $('#providerSelect').value);
  if (!provider) return;
  if (provider.baseUrl) $('#baseUrl').value = provider.baseUrl;
  if (provider.model) $('#modelName').value = provider.model;
});
$('#testBtn')?.addEventListener('click', testConnection);
$('#clearKey')?.addEventListener('click', () => {
  clearProfile();
  saveMode('scripted');
  refreshModeUi();
  $('#settingsStatus').textContent = 'Key removed from this browser.';
  $('#apiKey').value = '';
  $('#apiKey').placeholder = 'sk-…';
});
$('#settingsBtn')?.addEventListener('click', openSettings);
$('#closeSettings')?.addEventListener('click', () => $('#settingsDialog').close());
$('#demoBtn')?.addEventListener('click', () => {
  $('#request').value = DEMO_REQUEST;
  send(DEMO_REQUEST);
});
$('#send')?.addEventListener('click', () => send($('#request').value));
$('#request')?.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) send($('#request').value);
});

boot();
