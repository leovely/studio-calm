// Rendering for the desk: the transcript, the brief, the comparison table, the
// consent and confirmation dialogs, and the activity log. The runtime owns
// consent for peer contact and confirmation for irreversible actions; this module
// is the screen it talks to.

const $ = (sel) => document.querySelector(sel);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// Two decimals always, so $140.8 and $140.80 never sit in the same table.
const money = (n) => (typeof n === 'number'
  ? `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
  : '—');

const cap = (word) => String(word || '').charAt(0).toUpperCase() + String(word || '').slice(1);

/** 2026-12-19 → Sat 19 Dec 2026 (a date a visitor reads, not an ISO string). */
function prettyDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(String(iso))) return iso || '—';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function json(value, max = 260) {
  let text;
  try { text = JSON.stringify(value); } catch (err) { text = String(value); }
  if (!text) text = String(value);
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

let consentQueue = Promise.resolve();

/**
 * A modal built fresh for every question. Two cards can be pending at once (three
 * brokers may reach three sites together), and a reused element would answer the
 * wrong one, so each question gets its own dialog.
 */
function modal({ title, body, okLabel = 'OK', cancelLabel = 'Cancel', onAnswer }) {
  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.innerHTML = `
    <h2></h2>
    <div class="modal-body"></div>
    <div class="dialog-actions">
      <button type="button" data-answer="ok"></button>
      <button type="button" data-answer="no" class="ghost"></button>
    </div>`;
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('.modal-body').innerHTML = body;
  dialog.querySelector('[data-answer="ok"]').textContent = okLabel;
  dialog.querySelector('[data-answer="no"]').textContent = cancelLabel;
  document.body.append(dialog);

  return new Promise((resolve) => {
    let settled = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      if (dialog.open) dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.querySelectorAll('[data-answer]').forEach((btn) => {
      btn.onclick = () => {
        const answer = btn.dataset.answer;
        const value = onAnswer ? onAnswer(answer === 'ok', dialog) : answer === 'ok';
        settle(value);
      };
    });
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); settle(false); });
    dialog.showModal();
  });
}

export function createUi() {
  const transcript = $('#transcript');
  const activity = $('#activity');
  const originsList = $('#origins');

  const ui = {
    transcript,
    simulation: true,

    clear() {
      transcript.innerHTML = '';
    },

    busy(on, label = 'Working…') {
      $('#send').disabled = on;
      $('#send').textContent = on ? label : 'Ask the desk';
      document.body.classList.toggle('busy', on);
    },

    scroll() {
      transcript.scrollTop = transcript.scrollHeight;
    },

    userMessage(text) {
      transcript.insertAdjacentHTML('beforeend', `
        <div class="msg user"><div class="bubble">${esc(text)}</div></div>`);
      ui.scroll();
    },

    agentMessage(text, { author = 'Concierge', note = '' } = {}) {
      transcript.insertAdjacentHTML('beforeend', `
        <div class="msg agent">
          <div class="who">${esc(author)}<span class="dot"></span></div>
          <div class="bubble">${esc(text).replace(/\n/g, '<br>')}</div>
          ${note ? `<p class="note">${esc(note)}</p>` : ''}
        </div>`);
      ui.scroll();
    },

    /** A short system line in the transcript (empty input, reset, and so on). */
    notice(text) {
      transcript.insertAdjacentHTML('beforeend', `
        <div class="msg notice"><div class="bubble">${esc(text)}</div></div>`);
      ui.scroll();
    },

    /** A button inside the transcript that re-runs the visitor's last request. */
    retryButton(label, onClick) {
      const row = document.createElement('div');
      row.className = 'msg retry';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost retry-btn';
      btn.textContent = label;
      btn.onclick = onClick;
      row.append(btn);
      transcript.append(row);
      ui.scroll();
    },

    event(event) {
      const { kind, label, detail } = event;
      if (['router', 'plan', 'agent', 'tool', 'action', 'peer', 'consent', 'origin', 'reply', 'error'].includes(kind)) {
        const icon = {
          router: '⚙', plan: '▸', agent: '→', tool: '⚒', action: '✦', peer: '🌐', consent: '🤝', origin: '🌐', reply: '…', error: '⚠',
        }[kind] || '·';
        transcript.insertAdjacentHTML('beforeend', `
          <div class="ev ev-${esc(kind)}">
            <span class="ev-icon">${icon}</span>
            <div><span class="ev-label">${esc(label)}</span>${detail ? `<span class="ev-detail">${esc(detail)}</span>` : ''}</div>
          </div>`);
        ui.scroll();
      }
      ui.activity(event);
    },

    activity(event) {
      const line = document.createElement('div');
      line.className = `act act-${event.kind}`;
      const time = new Date(event.at || Date.now()).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      line.innerHTML = `<time>${time}</time><span>${esc(event.label)}</span>`;
      activity.append(line);
      while (activity.children.length > 60) activity.firstElementChild.remove();
      activity.scrollTop = activity.scrollHeight;
    },

    setOrigins(list) {
      originsList.innerHTML = list.length
        ? `Contacted: ${list.map((o) => `<code>${esc(o)}</code>`).join(' ')}`
        : 'No other site contacted yet.';
    },

    error(message, { code = '', hint = '' } = {}) {
      transcript.insertAdjacentHTML('beforeend', `
        <div class="msg error">
          <div class="bubble">
            <strong>${esc(message)}</strong>
            ${code ? `<span class="code">${esc(code)}</span>` : ''}
            ${hint ? `<p class="note">${esc(hint)}</p>` : ''}
          </div>
        </div>`);
      ui.scroll();
    },

    renderBrief(brief = {}) {
      const size = brief.bedrooms === 0 ? 'studio'
        : (brief.bedrooms !== undefined && brief.bedrooms !== null ? `${brief.bedrooms} bed` : 'not stated');
      const stairs = brief.stairs_flights === 0 ? 'ground floor'
        : (brief.stairs_flights !== undefined && brief.stairs_flights !== null
          ? `${brief.stairs_flights} flights of stairs` : 'not stated');
      const payment = brief.cash_ready === true ? 'cash'
        : brief.cash_ready === false ? 'card' : 'not stated';
      const dates = brief.date_flexible === true ? 'flexible'
        : brief.date_flexible === false ? 'fixed' : 'not stated';
      const negotiation = brief.cash_ready === true || brief.date_flexible === true
        ? 'on — the counter-offer round runs'
        : 'off — cash payment or a flexible date unlocks it';
      const date = brief.date || brief.move_date || brief.clean_date || brief.repair_date || '';
      $('#briefCard').innerHTML = `
        <h2>Your brief</h2>
        <dl class="facts">
          <dt>Services</dt><dd>${brief.services?.length ? brief.services.map((s) => `<span class="chip">${esc(cap(s))}</span>`).join(' ') : '<span class="muted-inline">not stated</span>'}</dd>
          <dt>Date</dt><dd>${date ? `<span title="${esc(date)}">${esc(prettyDate(date))}</span>` : '<span class="muted-inline">not stated</span>'}</dd>
          <dt>Size</dt><dd>${esc(size)}</dd>
          <dt>Stairs</dt><dd>${esc(stairs)}</dd>
          <dt>Budget</dt><dd>${brief.budget_total ? money(brief.budget_total) : '<span class="muted-inline">not stated</span>'}</dd>
          <dt>Payment</dt><dd>${esc(payment)}</dd>
          <dt>Dates</dt><dd>${esc(dates)}</dd>
          <dt>Negotiation</dt><dd class="${negotiation.startsWith('off') ? 'muted-inline' : ''}">${esc(negotiation)}</dd>
        </dl>`;
    },

    renderComparison(ranking, { holds = [] } = {}) {
      const target = $('#comparison');
      const reserve = $('#reserve');
      if (!ranking || !ranking.best_by_service || !Object.keys(ranking.best_by_service).length) {
        target.innerHTML = ranking?.verdict === 'no_offers'
          ? '<p class="muted">No vendor quote to compare yet. Give me a service and a date and each vendor agent returns its own price.</p>'
          : '<p class="muted">Vendor quotes will appear here, ranked.</p>';
        if (reserve) reserve.innerHTML = '';
        return;
      }
      const rows = [];
      for (const [service, entry] of Object.entries(ranking.services)) {
        const best = ranking.best_by_service?.[service] || null;
        for (const offer of entry.ranked) {
          const isBest = best && offer.quote_id === best.quote_id;
          rows.push(`
            <tr class="${isBest ? 'best' : ''}">
              <td class="svc">${esc(cap(service))}</td>
              <td class="vendor">${esc(offer.vendor)}${isBest ? '<span class="tag">best</span>' : ''}</td>
              <td class="num">${money(offer.total)}</td>
              <td class="c-rating">${offer.rating ? `${offer.rating}★` : '—'}</td>
              <td class="c-round">${offer.counter_offer ? 'counter' : 'first'}</td>
              <td class="num">${offer.score}</td>
            </tr>`);
        }
        for (const off of entry.unavailable || []) {
          rows.push(`
            <tr class="out">
              <td class="svc">${esc(cap(service))}</td>
              <td class="vendor">${esc(off.vendor)}</td>
              <td class="num">—</td>
              <td class="reason" colspan="3">${esc(off.reason)}${off.next_available ? ` · next available ${esc(prettyDate(off.next_available))}` : ''}</td>
            </tr>`);
        }
      }
      const budget = ranking.budget;
      const over = budget ? Math.round((ranking.recommended_total - budget) * 100) / 100 : 0;
      const topScoreTotal = Object.values(ranking.services || {})
        .reduce((sum, s) => sum + (s.ranked[0]?.total || 0), 0);
      const budgetSaved = Boolean(budget) && topScoreTotal > budget + 1e-9 && ranking.recommended_total <= budget + 1e-9;
      target.innerHTML = `
        <div class="compare-wrap">
          <table class="compare">
            <thead><tr><th>Service</th><th>Vendor</th><th class="num">Total</th><th class="c-rating">Rating</th><th class="c-round">Round</th><th class="num">Score</th></tr></thead>
            <tbody>${rows.join('')}</tbody>
          </table>
        </div>
        <p class="total">
          ${over > 0 ? 'Best available' : 'Recommended total'} <strong>${money(ranking.recommended_total)}</strong>
          ${budget ? `of a ${money(budget)} budget` : ''}
          ${budget && over > 0 ? `<span class="over">· ${money(over)} over budget</span>` : ''}
          ${budget && over <= 0 ? `<span class="under">· ${money(Math.abs(over))} to spare</span>` : ''}
          ${budgetSaved ? '<span class="muted"> · picked to stay inside your budget</span>' : ''}
          ${ranking.first_quotes_total && ranking.first_quotes_total !== ranking.recommended_total
            ? `<span class="muted"> · before negotiation ${money(ranking.first_quotes_total)}</span>` : ''}
        </p>
        <p class="legend">Score = 45 price · 30 can it serve your date · 25 rating</p>`;
      ui.attachReserveButtons(ranking, holds);
    },

    attachReserveButtons(ranking, holds = []) {
      const target = $('#reserve');
      const entries = Object.entries(ranking.best_by_service || {});
      if (!entries.length) { target.innerHTML = ''; return; }
      const held = new Map(holds.map((r) => [r.quote_id, r]));
      target.innerHTML = `
        <h2>Hold a slot</h2>
        <p class="muted">A hold asks the page for confirmation first, then returns a hold code. Nothing is paid, and one quote can hold only once.</p>
        <label class="field">Name <input id="reserveName" type="text" placeholder="Your name" autocomplete="name"></label>
        <div class="reserve-list">
          ${entries.map(([service, best]) => {
            const already = held.get(best.quote_id);
            const date = best.availability?.date || '';
            return `
            <button class="reserve-btn" data-quote="${esc(best.quote_id)}" data-date="${esc(date)}" data-vendor="${esc(best.vendor)}" ${already ? 'disabled' : ''}>
              ${already
                ? `Held · ${esc(already.code)} — ${esc(cap(service))}, ${esc(best.vendor)}, ${money(best.total)}${date ? ` · ${esc(prettyDate(date))}` : ''}`
                : `Hold ${esc(cap(service))}: ${esc(best.vendor)} ${money(best.total)}${date ? ` · ${esc(prettyDate(date))}` : ''}`}
            </button>`;
          }).join('')}
        </div>`;
      target.querySelectorAll('.reserve-btn').forEach((btn) => {
        btn.onclick = () => ui.onReserve?.({
          quote_id: btn.dataset.quote,
          date: btn.dataset.date,
          name: $('#reserveName').value,
          vendor: btn.dataset.vendor,
        });
      });
    },

    renderReservations(list = []) {
      const target = $('#reservations');
      target.innerHTML = list.length
        ? `<h2>Reservations</h2>${list.map((r) => `
            <div class="reservation">
              <strong>${esc(r.code)}</strong>
              <span>${esc(r.vendor)} · ${esc(cap(r.service))} · ${esc(prettyDate(r.date))} · ${money(r.total)}</span>
              <span class="muted">${esc(r.name)} · demo hold, nothing paid</span>
            </div>`).join('')}`
        : '<h2>Reservations</h2><p class="muted">No holds yet.</p>';
    },

    consent(info) {
      // One card at a time: several brokers may reach different vendor sites at
      // once, and each contact gets its own approval.
      const run = () => ui.consentNow(info);
      consentQueue = consentQueue.then(run, run);
      return consentQueue;
    },

    rememberedOrigins: new Set(),

    rememberOrigin(origin) {
      ui.rememberedOrigins.add(origin);
    },

    consentNow(info) {
      if (ui.rememberedOrigins.has(info.origin)) return { allow: true, rememberOrigin: true };
      const body = `
        <p><strong>${esc(info.label || info.name)}</strong> is a separate agent site at
        <code>${esc(info.base)}</code>.</p>
        <p>To ${esc(info.purpose || 'ask for a quote')}, this page will send it the request text below.
        Its agent then runs in <em>your</em> browser${ui.simulation
          ? ' (in simulation mode it needs no model key)'
          : ', on your model and key'}. The vendor never receives your
        key, your chat, or your other offers.</p>
        ${info.preview ? `<blockquote>${esc(info.preview)}</blockquote>` : ''}
        <p class="muted">Origin: ${esc(info.origin)}</p>
        <label class="remember"><input type="checkbox" data-remember> Allow every vendor site on this origin for the rest of this visit</label>
        <p class="muted small">All six demo vendors sit on this one origin, so ticking this box means the dialog
        will not appear for the other five. Leave it clear to approve each site on its own.</p>`;
      return modal({
        title: 'Contact another agent site?',
        body,
        okLabel: 'Allow this contact',
        cancelLabel: 'Do not contact',
        onAnswer: (allow, dialog) => {
          const rememberOrigin = allow && Boolean(dialog.querySelector('[data-remember]')?.checked);
          if (rememberOrigin) ui.rememberedOrigins.add(info.origin);
          return { allow, rememberOrigin };
        },
      });
    },

    confirm({ action, effect, args, destination, description }) {
      const body = `
        <p><strong>${esc(action)}</strong> <span class="effect">${esc(effect)}</span></p>
        <p>${esc(description || 'This changes something that cannot be undone by the page.')}</p>
        <p class="muted">Destination: ${esc(destination || 'this page')}</p>
        <pre>${esc(JSON.stringify(args, null, 2))}</pre>`;
      return modal({ title: 'Confirm this action', body, okLabel: 'Confirm', cancelLabel: 'Cancel' });
    },
  };

  return ui;
}
