// Rendering for the desk: the transcript, the brief, the comparison table, the
// consent and confirmation dialogs, and the activity log. The runtime owns
// consent for peer contact and confirmation for irreversible actions; this module
// is the screen it talks to.

const $ = (sel) => document.querySelector(sel);

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const money = (n) => (typeof n === 'number' ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : '—');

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
      $('#briefCard').innerHTML = `
        <h2>Your brief</h2>
        <dl class="facts">
          <dt>Services</dt><dd>${brief.services?.length ? brief.services.map((s) => `<span class="chip">${esc(s)}</span>`).join(' ') : '<span class="muted">not set</span>'}</dd>
          <dt>Date</dt><dd>${esc(brief.date || brief.move_date || '—')}</dd>
          <dt>Size</dt><dd>${brief.bedrooms ?? '—'} bed · ${brief.stairs_flights ?? 0} flights</dd>
          <dt>Budget</dt><dd>${brief.budget_total ? money(brief.budget_total) : '—'}</dd>
          <dt>Flexibility</dt><dd>${brief.cash_ready ? 'cash' : 'card'}${brief.date_flexible ? ' · flexible date' : ''}</dd>
        </dl>`;
    },

    renderComparison(ranking) {
      const target = $('#comparison');
      if (!ranking || !ranking.best_by_service || !Object.keys(ranking.best_by_service).length) {
        target.innerHTML = '<p class="muted">Vendor quotes will appear here, ranked.</p>';
        return;
      }
      const rows = [];
      for (const [service, best] of Object.entries(ranking.best_by_service)) {
        for (const offer of ranking.services[service].ranked) {
          const isBest = offer.quote_id === best.quote_id;
          rows.push(`
            <tr class="${isBest ? 'best' : ''}">
              <td>${esc(service)}</td>
              <td>${esc(offer.vendor)}${isBest ? '<span class="tag">best</span>' : ''}</td>
              <td class="num">${money(offer.total)}</td>
              <td>${offer.rating ? `${offer.rating}★` : '—'}</td>
              <td>${offer.counter_offer ? 'counter' : 'first'}</td>
              <td class="num">${offer.score}</td>
            </tr>`);
        }
        for (const off of ranking.services[service].unavailable || []) {
          rows.push(`
            <tr class="out">
              <td>${esc(service)}</td>
              <td>${esc(off.vendor)}</td>
              <td class="num">${money(off.total)}</td>
              <td colspan="2">${esc(off.reason)}</td>
              <td class="num">—</td>
            </tr>`);
        }
      }
      target.innerHTML = `
        <table class="compare">
          <thead><tr><th>Service</th><th>Vendor</th><th>Total</th><th>Rating</th><th>Round</th><th>Score</th></tr></thead>
          <tbody>${rows.join('')}</tbody>
        </table>
        <p class="total">
          Recommended total <strong>${money(ranking.recommended_total)}</strong>
          ${ranking.budget ? `of a ${money(ranking.budget)} budget` : ''}
          ${ranking.first_quotes_total && ranking.first_quotes_total !== ranking.recommended_total
            ? `<span class="muted"> · first quotes ${money(ranking.first_quotes_total)}</span>` : ''}
        </p>`;
      if (ranking.best_by_service) ui.attachReserveButtons(ranking);
    },

    attachReserveButtons(ranking) {
      const target = $('#reserve');
      const entries = Object.entries(ranking.best_by_service || {});
      if (!entries.length) { target.innerHTML = ''; return; }
      target.innerHTML = `
        <h2>Hold a slot</h2>
        <p class="muted">Reserving asks the page for confirmation, then returns a hold code. Nothing is paid.</p>
        <label class="field">Name <input id="reserveName" type="text" placeholder="Your name" autocomplete="name"></label>
        <div class="reserve-list">
          ${entries.map(([service, best]) => `
            <button class="reserve-btn" data-quote="${esc(best.quote_id)}" data-date="${esc(best.availability?.date || '')}" data-vendor="${esc(best.vendor)}">
              Hold ${esc(service)}: ${esc(best.vendor)} ${money(best.total)} · ${esc(best.availability?.date || '')}
            </button>`).join('')}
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
              <span>${esc(r.vendor)} · ${esc(r.service)} · ${esc(r.date)} · ${money(r.total)}</span>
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
        Its agent then runs in <em>your</em> browser, on your model and key. The vendor never receives your
        key, your chat, or your other offers.</p>
        ${info.preview ? `<blockquote>${esc(info.preview)}</blockquote>` : ''}
        <p class="muted">Origin: ${esc(info.origin)}</p>
        <label class="remember"><input type="checkbox" data-remember> Allow this origin for the rest of this visit</label>`;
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
