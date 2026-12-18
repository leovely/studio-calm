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
let lastRequest = '';
let lastRanking = null;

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
    const vendorCount = Math.max(0, network.tools.length - 1);
    $('#networkLine').textContent = `${entry.name} · 1 concierge + ${vendorCount} vendor agents · ${validateNetwork(network).names.size} names`;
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
  const text = String(request || '').trim();
  if (!text) {
    ui.notice('Type what you need first — for example “movers and a cleaner on 2026-12-22, budget $400”. Or press “Run the demo request”.');
    return;
  }
  // The published files load while the visitor may already be typing: wait for them
  // instead of dropping the message.
  if (!site) {
    ui.busy(true, 'Loading the network…');
    await bootPromise;
    ui.busy(false);
    if (!site) return;
  }
  // A new request opens a new round: the previous round's quotes, total and hold
  // buttons are dropped before any vendor is asked again.
  state.startRequest({ notes: text });
  lastRequest = text;
  lastRanking = null;
  ui.clear();
  ui.userMessage(text);
  ui.renderBrief(state.brief);
  ui.renderComparison(null);
  ui.renderReservations(state.reservations);
  ui.busy(true, 'Negotiating…');
  const { session, mode, profile } = sessionFor();
  ui.simulation = mode !== 'llm';
  if (mode === 'llm' && !profile) {
    ui.busy(false);
    ui.error('No model key is set, so the model-driven run cannot start. Nothing was called.', { code: 'no_key', hint: HINTS.no_key });
    return;
  }
  try {
    const result = await session.runFrontAgent(text);
    ui.agentMessage(result?.text || '(no answer)', { author: 'Concierge' });
    const ranking = result?.ranking || (await session.callSiteAction('rank_offers', {}, session.contextFor('hub'), null)).result;
    lastRanking = ranking;
    ui.renderComparison(ranking, { holds: state.reservations });
    ui.renderBrief(state.brief);
    ui.renderReservations(state.reservations);
    ui.setOrigins([...session.origins]);
    if (!Object.keys(ranking?.best_by_service || {}).length) {
      ui.retryButton('Run this request again', () => send(text));
    }
  } catch (err) {
    ui.error(err.message || 'The request stopped.', { code: err.code || 'run_failed', hint: hintFor(err) });
    ui.renderBrief(state.brief);
    ui.renderComparison(state.rank({}), { holds: state.reservations });
    ui.setOrigins([...session.origins]);
    ui.retryButton('Run this request again', () => send(text));
  } finally {
    session.close();
    ui.busy(false);
  }
}

const pretty = (iso) => {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso || '';
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso
    : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

async function reserve({ quote_id, date, name }) {
  if (!site) return;
  const existing = state.holdsByQuote().get(quote_id);
  if (existing) {
    ui.agentMessage(`${existing.code} already holds ${existing.vendor} on ${pretty(existing.date)}. Nothing was added — one quote holds once.`, { author: 'Desk' });
    return;
  }
  if (!name || !name.trim()) {
    ui.error('Type your name for the hold first — the page needs it for the reservation.', { code: 'missing_name' });
    return;
  }
  const { session } = sessionFor();
  try {
    const out = await session.callSiteAction('reserve_slot', { quote_id, date, name }, session.contextFor('hub'), null);
    if (out.status === 'succeeded' && out.result?.ok) {
      const held = out.result.reservation;
      if (out.result.already) {
        ui.agentMessage(`Already held: ${held.code} — ${held.vendor}, ${pretty(held.date)}. Nothing was added.`, { author: 'Desk' });
      } else {
        ui.agentMessage(`Held: ${held.code} — ${held.vendor}, ${pretty(held.date)}, $${held.total}. Demo hold only; nothing was paid.`, { author: 'Desk' });
      }
    } else if (out.status === 'cancelled') {
      ui.agentMessage('No hold was placed; you cancelled the confirmation.', { author: 'Desk' });
    } else {
      ui.error(out.result?.reason || out.message || 'The hold did not go through.', { code: out.status });
    }
    ui.renderReservations(state.reservations);
    if (lastRanking) ui.renderComparison(lastRanking, { holds: state.reservations });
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
  if (mode === 'llm' && profile) {
    badge.textContent = `Model: ${profile.model}`;
    badge.className = 'badge badge-llm';
  } else if (mode === 'llm') {
    badge.textContent = 'Model mode · no key';
    badge.className = 'badge badge-warn';
  } else {
    badge.textContent = 'Simulation';
    badge.className = 'badge badge-sim';
  }
  $('#modeHint').textContent = mode === 'llm' && profile
    ? `Running on your key via ${profile.baseUrl} · ${maskKey(profile.apiKey)}`
    : mode === 'llm'
      ? 'Model mode needs a router URL, a model and a key — add them under ⚙ AI model settings, or switch to Simulation.'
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
    const typedKey = $('#apiKey').value.trim();
    const apiKey = typedKey || existing?.apiKey;
    const profile = saveProfile({
      providerId: $('#providerSelect').value,
      baseUrl: $('#baseUrl').value,
      model: $('#modelName').value,
      apiKey,
    });
    // A key typed into the field is a request to run on it: saving a key never leaves
    // the page in Simulation with a model configured. The visitor can still pick
    // Simulation on a later visit, which stores that choice explicitly.
    saveMode($('#modeLlm').checked || Boolean(typedKey) ? 'llm' : 'scripted');
    refreshModeUi();
    status.textContent = `Saved for this browser only. Key: ${maskKey(profile.apiKey)}.`;
    setTimeout(() => $('#settingsDialog').close(), 600);
  } catch (err) {
    status.textContent = err.message;
  }
});

// Typing a key picks "Run on my key", so the key is not saved into a mode that would
// never use it.
$('#apiKey')?.addEventListener('input', () => {
  if ($('#apiKey').value.trim() && !$('#modeLlm').checked) $('#modeLlm').checked = true;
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
  if (event.key !== 'Enter' || event.shiftKey) return;
  event.preventDefault();
  send($('#request').value);
});

const bootPromise = boot();
