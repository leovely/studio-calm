/* Skyline Draft Blitz — view layer.
 * Pure DOM: no framework, no build step, so the booth can run the game from a
 * USB stick or a static host with nothing to install. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  function el(id) { return document.getElementById(id); }
  function make(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  var toastTimer = null;

  var UI = {
    el: el,
    make: make,

    refs: {
      app: el('app'),
      screens: {
        attract: el('screen-attract'),
        play: el('screen-play'),
        result: el('screen-result'),
        share: el('screen-share'),
        board: el('screen-board')
      },
      score: el('score'),
      streak: el('streak'),
      mult: el('mult'),
      clock: el('clock'),
      clockFill: el('clockFill'),
      clockValue: el('clockValue'),
      call: el('call'),
      callRole: el('callRole'),
      callPower: el('callPower'),
      callBan: el('callBan'),
      callBanRole: el('callBanRole'),
      callTimerFill: el('callTimerFill'),
      cards: el('cards'),
      lineup: el('lineup'),
      attractTop: el('attractTop'),
      boardList: el('boardList'),
      boardNote: el('boardNote'),
      fx: el('fx'),
      toast: el('toast'),
      mute: el('btnMute'),
      initials: el('initials'),
      skyStars: el('skyStars')
    },

    /* ------------------------------------------------------------ screens */
    show: function (name) {
      Object.keys(UI.refs.screens).forEach(function (key) {
        var node = UI.refs.screens[key];
        var on = key === name;
        node.hidden = !on;
        node.classList.toggle('is-on', on);
      });
      UI.refs.app.setAttribute('data-screen', name);
    },

    stars: function () {
      var host = UI.refs.skyStars;
      if (!host || host.childElementCount) return;
      var frag = document.createDocumentFragment();
      for (var i = 0; i < 46; i++) {
        var s = make('i', 'star');
        s.style.left = (Math.random() * 100).toFixed(2) + '%';
        s.style.top = (Math.random() * 100).toFixed(2) + '%';
        s.style.setProperty('--dur', (2.4 + Math.random() * 4).toFixed(2) + 's');
        s.style.animationDelay = (Math.random() * 4).toFixed(2) + 's';
        s.style.opacity = (0.2 + Math.random() * 0.5).toFixed(2);
        frag.appendChild(s);
      }
      host.appendChild(frag);
    },

    /* ------------------------------------------------------------- cards */
    renderCards: function (cards, list) {
      var host = UI.refs.cards;
      host.innerHTML = '';
      cards.forEach(function (op, index) {
        var role = list.roles[op.role];
        var card = make('button', 'opcard');
        card.type = 'button';
        card.setAttribute('data-index', String(index));
        card.setAttribute('data-op', op.id);
        card.setAttribute('aria-label', role.name + ' ' + op.name + ', power ' + op.power);
        card.style.setProperty('--role-color', role.color);

        card.appendChild(make('div', 'opcard__top',
          '<span class="opcard__emblem" aria-hidden="true">' + list.emblem(op.role) + '</span>' +
          '<span class="opcard__role">' + role.name + '</span>'));

        /* oversized watermark emblem so a tall card reads as designed space */
        card.appendChild(make('div', 'opcard__hero', list.emblem(op.role)));

        card.appendChild(make('div', 'opcard__name',
          UI.escape(op.name) + '<small>' + UI.escape(op.call) + '</small>'));

        var pips = '';
        for (var p = 1; p <= 9; p++) pips += '<i class="' + (p <= op.power ? 'on' : '') + '"></i>';
        card.appendChild(make('div', 'opcard__power',
          '<div class="opcard__powerrow"><span class="opcard__powerlabel">POWER</span>' +
          '<span class="opcard__powernum">' + op.power + '</span></div>' +
          '<div class="opcard__bar">' + pips + '</div>'));

        host.appendChild(card);
      });
    },

    /* A new round must not show the previous round's cards, even for the two
       seconds of the READY beat. */
    clearCards: function () {
      UI.refs.cards.innerHTML = '';
    },

    flagCard: function (index, text, ok) {
      var card = UI.refs.cards.querySelector('[data-index="' + index + '"]');
      if (!card) return;
      card.classList.add(ok ? 'is-correct' : 'is-wrong');
      card.appendChild(make('span', 'opcard__flag' + (ok ? ' opcard__flag--ok' : ''), text));
      Array.prototype.forEach.call(UI.refs.cards.children, function (other) {
        if (other !== card) other.classList.add('is-dim');
      });
    },

    /* --------------------------------------------------------------- hud */
    setScore: function (score) { UI.refs.score.textContent = score.toLocaleString('en-US'); },
    setStreak: function (combo, mult) {
      UI.refs.streak.textContent = String(combo);
      UI.refs.mult.textContent = '\u00d7' + mult.toFixed(1);
    },
    setClock: function (timeLeft, total) {
      var ratio = Math.max(0, Math.min(1, timeLeft / total));
      UI.refs.clockFill.style.strokeDashoffset = String(326.7 * (1 - ratio));
      UI.refs.clockValue.textContent = Math.max(0, timeLeft).toFixed(1);
      UI.refs.clock.classList.toggle('is-warn', timeLeft <= 10 && timeLeft > 5);
      UI.refs.clock.classList.toggle('is-danger', timeLeft <= 5);
    },
    setCallTimer: function (ratio) {
      UI.refs.callTimerFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, ratio)) + ')';
      UI.refs.call.classList.toggle('is-hot', ratio < 0.35);
    },
    setCall: function (prompt, list) {
      var role = list.roles[prompt.role];
      UI.refs.call.classList.remove('is-ready');
      UI.refs.callRole.textContent = role.name;
      UI.refs.callRole.style.setProperty('--role-color', role.color);
      if (prompt.powerMin > 0) {
        UI.refs.callPower.hidden = false;
        UI.refs.callPower.textContent = 'POWER ' + prompt.powerMin + '+';
      } else {
        UI.refs.callPower.hidden = true;
      }
      if (prompt.ban) {
        UI.refs.callBan.hidden = false;
        UI.refs.callBanRole.textContent = list.roles[prompt.ban].name;
      } else {
        UI.refs.callBan.hidden = true;
      }
    },

    /* Between "TAP TO PLAY" and the first call: a short, unmissable ready beat, so
       a first-time visitor is not already losing the first call. */
    showReady: function (text) {
      UI.refs.call.classList.add('is-ready');
      UI.refs.callRole.textContent = text;
      UI.refs.callRole.style.setProperty('--role-color', 'var(--cyan)');
      UI.refs.callPower.hidden = true;
      UI.refs.callBan.hidden = true;
      UI.setCallTimer(0);
    },

    /* ------------------------------------------------------------ lineup */
    buildLineup: function (size) {
      UI.refs.lineup.innerHTML = '';
      for (var i = 0; i < size; i++) {
        UI.refs.lineup.appendChild(make('div', 'slot', ''));
      }
    },
    fillSlot: function (index, op, list) {
      var slot = UI.refs.lineup.children[index];
      if (!slot) return;
      var role = list.roles[op.role];
      slot.classList.add('filled');
      slot.style.setProperty('--role-color', role.color);
      slot.textContent = op.name.split(' ').pop().toUpperCase();
      slot.title = role.name + ' \u2014 ' + op.name;
    },
    clearLineup: function (bonus) {
      Array.prototype.forEach.call(UI.refs.lineup.children, function (slot) {
        slot.classList.add('flash');
      });
      window.setTimeout(function () {
        Array.prototype.forEach.call(UI.refs.lineup.children, function (slot) {
          slot.classList.remove('filled', 'flash');
          slot.textContent = '';
          slot.removeAttribute('title');
          slot.removeAttribute('style');
        });
      }, 420);
    },

    /* ---------------------------------------------------------------- fx */
    /* Score feedback is anchored to the card that was tapped: the eye is
       already there, so the number does not have to be hunted for. */
    cardEl: function (index) {
      return UI.refs.cards.querySelector('[data-index="' + index + '"]');
    },

    pop: function (text, bad, anchor, slot) {
      var host = UI.refs.fx;
      var cls = 'pop' + (bad ? ' pop--bad' : '');
      if (slot === 'streak') cls += ' pop--streak';
      else if (slot === 'score') cls += ' pop--score';
      var node = make('div', cls, text);
      if (anchor && anchor.getBoundingClientRect) {
        var rect = anchor.getBoundingClientRect();
        var share = slot === 'streak' ? 0.2 : slot === 'score' ? 0.62 : 0.34;
        node.style.left = (rect.left + rect.width / 2) + 'px';
        node.style.top = (rect.top + rect.height * share) + 'px';
      } else {
        node.style.left = '50%';
        node.style.top = '26%';
      }
      host.appendChild(node);
      window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 900);
    },

    toast: function (message, bad, ms) {
      var t = UI.refs.toast;
      t.textContent = message;
      t.classList.add('is-on');
      t.classList.toggle('is-bad', !!bad);
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () { t.classList.remove('is-on'); }, ms || 1800);
    },

    clearToast: function () {
      if (toastTimer) window.clearTimeout(toastTimer);
      toastTimer = null;
      UI.refs.toast.classList.remove('is-on', 'is-bad');
      UI.refs.toast.textContent = '';
    },

    /* -------------------------------------------------------------- lists */
    renderAttractTop: function (entries) {
      var host = UI.refs.attractTop;
      host.innerHTML = '';
      var top = entries.slice(0, 3);
      if (!top.length) {
        host.appendChild(make('li', '', '<span class="mini-board__empty">No runs yet — set the first score.</span>'));
        return;
      }
      top.forEach(function (entry, i) {
        host.appendChild(make('li', '',
          '<span class="rank">' + (i + 1) + '</span>' +
          '<span class="who">' + UI.escape(entry.name) + (entry.sim ? ' <span class="tag">SIM</span>' : '') + '</span>' +
          '<span class="pts">' + entry.score.toLocaleString('en-US') + '</span>'));
      });
    },

    renderBoard: function (entries, highlightId) {
      var host = UI.refs.boardList;
      host.innerHTML = '';
      if (!entries.length) {
        host.appendChild(make('li', '', '<span class="nm">Board is empty</span><span></span><span></span><span class="sc">0</span>'));
      }
      entries.forEach(function (entry, i) {
        var li = make('li', '');
        if (entry.id === highlightId) li.classList.add('is-you');
        if (entry.sim) li.classList.add('is-demo');
        li.appendChild(make('span', 'pos', String(i + 1)));
        li.appendChild(make('span', 'nm', UI.escape(entry.name) + (entry.sim ? ' <span class="tag">SIM</span>' : '')));
        li.appendChild(make('span', 'meta', entry.acc + '% \u00b7 ' + entry.combo + 'x'));
        li.appendChild(make('span', 'sc', entry.score.toLocaleString('en-US')));
        host.appendChild(li);
      });
      UI.refs.boardNote.textContent =
        'SIM entries are sample scores for the demo. Real runs are saved on this device only.';
    },

    /* ------------------------------------------------------------- result */
    renderResult: function (run) {
      el('resultScore').textContent = run.score.toLocaleString('en-US');
      var tier = el('resultTier');
      tier.textContent = run.tier.name;
      tier.setAttribute('data-tier', run.tier.name);
      el('resultLine').textContent = run.tier.line;
      el('statPicks').textContent = String(run.picks);
      el('statAcc').textContent = run.accuracy + '%';
      el('statCombo').textContent = String(run.bestCombo);
      el('statRank').textContent = run.rank ? '#' + run.rank : '—';

      /* The initials survive a trip to the share card or the board, and a saved run
         cannot be saved twice (or edited into a second entry). */
      var input = el('initials');
      var button = el('btnSave');
      if (input) {
        if (run.saved || !input.value) input.value = run.name || '';
        input.disabled = Boolean(run.saved);
      }
      if (button) {
        button.disabled = Boolean(run.saved);
        button.textContent = run.saved ? 'SAVED TO BOOTH BOARD' : 'SAVE TO BOOTH BOARD';
      }
      el('saveHint').textContent = run.saved
        ? 'Saved as ' + run.name + ' — tap LEADERBOARD to see the board.'
        : '3 letters, or tap LEADERBOARD to see the board.';
    },

    /* -------------------------------------------------------------- share */
    renderShare: function (run, list) {
      el('cardScore').textContent = run.score.toLocaleString('en-US');
      el('cardTier').textContent = run.tier.name;

      var stats = el('cardStats');
      stats.innerHTML =
        '<div><b>' + run.picks + '</b><span>PICKS</span></div>' +
        '<div><b>' + run.accuracy + '%</b><span>ACCURACY</span></div>' +
        '<div><b>' + run.bestCombo + 'x</b><span>BEST STREAK</span></div>';

      var roster = el('cardRoster');
      roster.innerHTML = '';
      run.roster.slice(-5).forEach(function (op) {
        var chip = make('i', '', UI.escape(op.name.split(' ').pop().toUpperCase()));
        chip.style.setProperty('--rc', list.roles[op.role].color);
        roster.appendChild(chip);
      });

      el('shareText').textContent = run.picks <= 1
        ? 'I fumbled the draft: ' + run.picks + ' pick and ' + run.score.toLocaleString('en-US')
          + ' points in 30 seconds on Skyline Draft Blitz. Your turn. ' + DB.config.share.hashtag
        : 'I drafted ' + run.picks + ' operatives and scored ' + run.score.toLocaleString('en-US')
          + ' in 30 seconds on Skyline Draft Blitz (' + run.tier.name + '). '
          + 'Beat me at the booth. ' + DB.config.share.hashtag;

      /* The QR encodes the live booth URL from config.js, so a phone that scans the
         card actually lands on the game. */
      UI.drawQr(el('qrCanvas'), DB.config.share.url);
    },

    drawQr: function (canvas, text) {
      if (!canvas || !canvas.getContext) return;
      try {
        if (DB.qr && DB.qr.draw(canvas, text)) return;
      } catch (e) { /* fall through to a readable fallback */ }
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0b1226';
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px monospace';
      ctx.fillText('QR unavailable', canvas.width / 2, canvas.height / 2);
    },

    /* --------------------------------------------------------------- misc */
    setMute: function (muted) {
      UI.refs.mute.textContent = muted ? 'MUTED' : 'SOUND';
      UI.refs.mute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    },

    escape: function (text) {
      return String(text).replace(/[&<>"']/g, function (c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }
  };

  DB.ui = UI;
})(window.DraftBlitz);
