/* Skyline Draft Blitz — bootstrap and booth wiring.
 * Attract screen -> round -> result -> leaderboard, plus the kiosk helpers a
 * booth volunteer actually needs: instant reset, mute, idle auto-reset. */
(function () {
  'use strict';

  var DB = window.DraftBlitz;
  var UI = DB.ui;
  var game = DB.game;
  var C = DB.config;

  var lastInput = Date.now();
  var lastRunId = null;

  function touch() { lastInput = Date.now(); }

  function refreshAttract() {
    DB.board.init();
    UI.renderAttractTop(DB.board.top(3));
  }

  function goAttract() {
    game.collectStray();
    game.setPhase('attract');
    UI.clearToast();
    UI.show('attract');
    refreshAttract();
  }

  function startRound() {
    DB.audio.unlock();
    lastRunId = null;
    game.start();
    touch();
  }

  function showBoard() {
    var run = game.lastRun();
    UI.renderBoard(DB.board.top(10), run && run.id ? run.id : null);
    UI.show('board');
    game.setPhase('board');
  }

  function showShare() {
    var run = game.lastRun();
    if (!run) { goAttract(); return; }
    UI.renderShare(run, DB.data);
    UI.show('share');
    game.setPhase('share');
  }

  function showResult() {
    var run = game.lastRun();
    if (!run) { goAttract(); return; }
    UI.renderResult(run);
    UI.show('result');
    game.setPhase('result');
  }

  /* ------------------------------------------------------------- wiring */
  function bind() {
    UI.el('btnStart').addEventListener('click', startRound);
    UI.el('btnAgain').addEventListener('click', startRound);
    UI.el('btnBoardPlay').addEventListener('click', startRound);
    UI.el('btnBoard').addEventListener('click', showBoard);
    UI.el('btnBoardBack').addEventListener('click', showResult);
    UI.el('btnShare').addEventListener('click', showShare);
    UI.el('btnShareBack').addEventListener('click', showResult);

    UI.refs.cards.addEventListener('click', function (ev) {
      var card = ev.target.closest ? ev.target.closest('.opcard') : null;
      if (!card) return;
      DB.audio.unlock();
      touch();
      game.attempt(Number(card.getAttribute('data-index')));
    });

    UI.refs.mute.addEventListener('click', function () {
      DB.audio.unlock();
      UI.setMute(DB.audio.toggle());
      touch();
    });

    UI.el('saveForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var value = UI.el('initials').value;
      var run = game.save(value);
      if (run && run.id) lastRunId = run.id;
      refreshAttract();
      UI.el('initials').blur();
      touch();
    });

    /* Initials are three letters or digits: anything else is dropped as it is typed. */
    UI.el('initials').addEventListener('input', function () {
      var clean = this.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
      if (clean !== this.value) this.value = clean;
    });

    UI.el('btnCopy').addEventListener('click', function () {
      var text = UI.el('shareText').textContent;
      var done = function () { UI.toast('Caption copied', false, 1400); };
      var fail = function () { UI.toast('Select the caption and copy it', true, 1800); };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done, fail);
      } else {
        fail();
      }
    });

    /* staff panel ------------------------------------------------------- */
    UI.el('btnStaff').addEventListener('click', function () {
      UI.el('staff').hidden = false;
      refreshStaffLabels();
      /* An accidental tap on the gear must not cost the visitor their round: the
         clock stops while the panel is open and resumes when it closes. */
      if (game.phase() === 'play' && game.isArmed()) {
        game.pause(true);
        UI.toast('Paused — close this menu to carry on', false, 2200);
      }
      touch();
    });
    function closeStaff() {
      UI.el('staff').hidden = true;
      if (game.isPaused()) {
        game.pause(false);
        UI.toast('Back to the round', false, 1200);
      }
      touch();
    }
    UI.el('staffClose').addEventListener('click', closeStaff);
    UI.el('staff').addEventListener('click', function (ev) {
      if (ev.target === UI.el('staff')) closeStaff();
    });

    UI.el('staffNext').addEventListener('click', function () {
      UI.el('staff').hidden = true;
      if (game.isPaused()) game.pause(false);
      UI.el('initials').value = '';
      goAttract();
      UI.toast('Ready for the next player', false, 1500);
    });

    /* Clearing the board is irreversible, so it takes a second, deliberate tap and
       then restores the six sample rows (no reload needed). */
    var clearArmed = 0;
    function disarmClear() {
      clearArmed = 0;
      UI.el('staffClear').textContent = 'CLEAR BOOTH BOARD';
      UI.el('staffClear').classList.remove('btn--danger');
    }
    UI.el('staffClear').addEventListener('click', function () {
      if (!clearArmed) {
        clearArmed = window.setTimeout(disarmClear, 10000);
        UI.el('staffClear').textContent = 'TAP AGAIN TO CLEAR';
        UI.el('staffClear').classList.add('btn--danger');
        return;
      }
      window.clearTimeout(clearArmed);
      disarmClear();
      DB.board.clearAll();
      refreshAttract();
      if (game.phase() === 'board') showBoard();
      UI.toast('Booth board cleared — sample scores restored', false, 2400);
    });

    UI.el('staffSound').addEventListener('click', function () {
      UI.setMute(DB.audio.toggle());
      refreshStaffLabels();
    });

    UI.el('staffSim').addEventListener('click', function () {
      C.simulateRivals = !C.simulateRivals;
      refreshStaffLabels();
      UI.toast(C.simulateRivals ? 'Simulated booth scores ON' : 'Simulated booth scores OFF', false, 1500);
    });

    UI.el('staffIdle').addEventListener('click', function () {
      C.idleResetSeconds = C.idleResetSeconds === 45 ? 0 : 45;
      refreshStaffLabels();
    });

    /* keyboard ---------------------------------------------------------- */
    document.addEventListener('keydown', function (ev) {
      touch();
      var key = ev.key;
      var screen = UI.refs.app.getAttribute('data-screen');

      if (key === 'Escape') { if (!UI.el('staff').hidden) { closeStaff(); } return; }
      if (key === 'm' || key === 'M') {
        UI.setMute(DB.audio.toggle());
        return;
      }
      if (key === 'r' || key === 'R') {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        goAttract();
        return;
      }
      if (screen === 'attract' && (key === ' ' || key === 'Enter')) {
        var focused = document.activeElement;
        if (focused && (focused.tagName === 'BUTTON' || focused.tagName === 'INPUT')) return;
        ev.preventDefault();
        startRound();
        return;
      }
      if (screen === 'play' && ['1', '2', '3'].indexOf(key) >= 0) {
        ev.preventDefault();
        DB.audio.unlock();
        game.attempt(Number(key) - 1);
      }
    });

    document.addEventListener('pointerdown', touch, { passive: true });

    /* kiosk idle -------------------------------------------------------- */
    window.setInterval(function () {
      if (C.idleResetSeconds <= 0) return;
      var screen = UI.refs.app.getAttribute('data-screen');
      if (screen === 'play' || screen === 'attract') return;
      var active = document.activeElement;
      if (active && active.tagName === 'INPUT' && active.value) return;
      if (Date.now() - lastInput > C.idleResetSeconds * 1000) goAttract();
    }, 1000);

    /* simulated booth feed (demo only, tagged SIM) ---------------------- */
    window.setInterval(function () {
      if (!C.simulateRivals) return;
      var screen = UI.refs.app.getAttribute('data-screen');
      if (screen === 'play' || screen === 'share') return;
      if (Math.random() > 0.4) return;
      var entry = DB.board.addSimRival();
      refreshAttract();
      UI.toast('SIM booth feed \u00b7 ' + entry.name + ' posted ' + entry.score.toLocaleString('en-US'), false, 2200);
    }, Math.round((C.rivalEvery[0] + C.rivalEvery[1]) / 2 * 1000 / 4));

    /* pause audio context politely when the tab is hidden */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) touch();
    });
  }

  function refreshStaffLabels() {
    UI.el('staffSound').textContent = DB.audio.isMuted() ? 'OFF' : 'ON';
    UI.el('staffSim').textContent = C.simulateRivals ? 'ON' : 'OFF';
    UI.el('staffIdle').textContent = C.idleResetSeconds === 0 ? 'OFF' : C.idleResetSeconds + 's';
  }

  /* --------------------------------------------------------------- boot */
  function boot() {
    UI.stars();
    UI.buildLineup(C.lineupSize);
    UI.setMute(DB.audio.isMuted());
    refreshAttract();
    bind();
    window.requestAnimationFrame(game.frame);
  }

  DB.app = {
    onPhase: function () { touch(); },
    refreshStaffLabels: refreshStaffLabels
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
