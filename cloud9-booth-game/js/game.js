/* Skyline Draft Blitz — game engine.
 * One requestAnimationFrame loop drives the 30-second round. The engine owns
 * the rules (call generation, scoring, streaks) and hands the view to ui.js. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  var C = DB.config;
  var list = DB.data;
  var UI = DB.ui;

  var state = {
    phase: 'attract',        // attract | play | result | share | board
    armed: false,            // false during the READY / SET / GO beat
    paused: false,           // true while the staff panel is open during a round
    timeLeft: 0,
    score: 0,
    combo: 0,
    bestCombo: 0,
    attempts: 0,
    correct: 0,
    promptIndex: 0,
    prompt: null,
    decisionLeft: 0,
    decisionWindow: C.decision.start,
    picks: [],
    slot: 0,
    locked: false,
    lastTickSecond: 99,
    run: null
  };

  var rafId = null;
  var lastTs = 0;
  var pending = null;       // timeout handle for "next call" transitions
  var countdownTimer = null;

  function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function byRole(role) {
    return list.operatives.filter(function (op) { return op.role === role; });
  }

  /* ------------------------------------------------------------ call maker
   * Level 1: role only.
   * Level 2: role + minimum power (one same-role card is too weak).
   * Level 3: role + power + a banned role that is always on the table.
   * Every call has exactly one legal answer. */
  function makePrompt(level) {
    var needRole = rand(list.roleOrder);
    var powerMin = level >= 2 ? rand([6, 7, 8]) : 0;
    var ban = level >= 3 ? rand(list.roleOrder.filter(function (r) { return r !== needRole; })) : null;

    var legal = byRole(needRole).filter(function (op) { return op.power >= powerMin; });
    var correct = rand(legal);

    var trap, third;
    if (level >= 2) {
      /* same role, not strong enough — punishes pattern matching on role alone */
      var weak = byRole(needRole).filter(function (op) {
        return op.id !== correct.id && op.power < powerMin;
      });
      trap = weak.length ? rand(weak) : rand(byRole(needRole).filter(function (op) { return op.id !== correct.id; }));
    } else {
      trap = rand(byRole(rand(list.roleOrder.filter(function (r) { return r !== needRole; }))));
    }

    if (ban) {
      /* the banned role is always visible, so reading the ban actually matters */
      third = rand(byRole(ban));
    } else {
      var otherRoles = list.roleOrder.filter(function (r) {
        return r !== needRole && (!trap || r !== trap.role);
      });
      third = rand(byRole(rand(otherRoles)));
    }

    var cards = [correct, trap, third];
    /* de-duplicate defensively (same operative can't appear twice) */
    if (cards[1].id === cards[0].id) cards[1] = rand(byRole(rand(list.roleOrder)));
    if (cards[2].id === cards[0].id || cards[2].id === cards[1].id) cards[2] = rand(byRole(rand(list.roleOrder)));

    for (var i = cards.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = cards[i]; cards[i] = cards[j]; cards[j] = tmp;
    }

    return {
      role: needRole,
      powerMin: powerMin,
      ban: ban,
      cards: cards,
      answerId: correct.id
    };
  }

  function windowFor(index) {
    return Math.max(C.decision.min, C.decision.start - C.decision.shrinkPerCall * index);
  }

  function levelFor(index) {
    if (index + 1 >= C.levelSteps.banFrom) return 3;
    if (index + 1 >= C.levelSteps.thresholdFrom) return 2;
    return 1;
  }

  /* --------------------------------------------------------------- rounds */
  function start() {
    clearPending();
    clearCountdown();
    state.phase = 'play';
    state.armed = false;
    state.paused = false;
    state.locked = true;
    state.prompt = null;
    state.timeLeft = C.roundSeconds;
    state.score = 0;
    state.combo = 0;
    state.bestCombo = 0;
    state.attempts = 0;
    state.correct = 0;
    state.promptIndex = 0;
    state.picks = [];
    state.slot = 0;
    state.run = null;
    state.lastTickSecond = 99;

    UI.clearCards();
    UI.buildLineup(C.lineupSize);
    UI.setScore(0);
    UI.setStreak(0, 1);
    UI.setClock(C.roundSeconds, C.roundSeconds);
    UI.show('play');
    UI.clearToast();
    DB.audio.play('start');
    countdown();
  }

  /* A short ready beat before the first call: three beats, ~2 s in total, so the
     visitor can see the board before the 30 seconds start running. */
  function countdown() {
    var steps = ['READY', 'SET', 'GO'];
    var index = 0;
    UI.showReady(steps[0]);
    countdownTimer = window.setInterval(function () {
      index += 1;
      if (index < steps.length) { UI.showReady(steps[index]); return; }
      clearCountdown();
      if (state.phase !== 'play') return;
      state.armed = true;
      state.locked = false;
      nextPrompt();
    }, 620);
  }

  function clearCountdown() {
    if (countdownTimer) { window.clearInterval(countdownTimer); countdownTimer = null; }
  }

  function nextPrompt() {
    if (state.phase !== 'play') return;
    var level = levelFor(state.promptIndex);
    state.prompt = makePrompt(level);
    state.decisionWindow = windowFor(state.promptIndex);
    state.decisionLeft = state.decisionWindow;
    state.promptIndex += 1;

    UI.setCall(state.prompt, list);
    UI.renderCards(state.prompt.cards, list);
    UI.setCallTimer(1);
    state.locked = false;
  }

  function multiplier() {
    return 1 + Math.min(state.combo, C.score.comboCap) * C.score.comboStep;
  }

  function attempt(index) {
    if (state.phase !== 'play' || state.locked || !state.armed || state.paused) return;
    var prompt = state.prompt;
    if (!prompt || !prompt.cards[index]) return;
    var card = prompt.cards[index];
    state.locked = true;
    state.attempts += 1;

    var reason = null;
    if (prompt.ban && card.role === prompt.ban) reason = 'BANNED ROLE';
    else if (card.role !== prompt.role) reason = 'WRONG ROLE';
    else if (card.power < prompt.powerMin) reason = 'POWER TOO LOW';

    if (reason) {
      /* --- miss ------------------------------------------------------- */
      state.combo = 0;
      state.timeLeft = Math.max(0, state.timeLeft - C.wrongPenaltySeconds);
      UI.setStreak(0, 1);
      UI.flagCard(index, reason, false);
      UI.pop('-' + C.wrongPenaltySeconds.toFixed(0) + 's', true, UI.cardEl(index), 'score');
      UI.toast(reason + '  −' + C.wrongPenaltySeconds.toFixed(0) + 's', true, 1100);
      DB.audio.play('miss');
      pending = window.setTimeout(function () {
        if (state.timeLeft <= 0) { endRound(); return; }
        nextPrompt();
      }, 400);
      return;
    }

    /* --- hit ----------------------------------------------------------- */
    state.combo += 1;
    state.correct += 1;
    if (state.combo > state.bestCombo) state.bestCombo = state.combo;

    var speed = state.decisionWindow > 0 ? state.decisionLeft / state.decisionWindow : 0;
    var mult = multiplier();
    var points = Math.round((C.score.base + C.score.speedMax * speed) * mult);

    state.score += points;
    state.picks.push(card);
    UI.setScore(state.score);
    UI.setStreak(state.combo, mult);
    UI.flagCard(index, '+' + points, true);
    UI.fillSlot(state.slot, card, list);
    state.slot += 1;

    if (state.combo >= 3) {
      DB.audio.play('streak', state.combo);
      UI.pop('STREAK \u00d7' + mult.toFixed(1), false, UI.cardEl(index), 'streak');
    } else {
      DB.audio.play('pick');
    }
    UI.pop('+' + points, false, UI.cardEl(index), 'score');

    if (state.slot >= C.lineupSize) {
      state.score += C.rosterBonus;
      state.slot = 0;
      UI.setScore(state.score);
      UI.clearLineup();
      UI.toast('ROSTER LOCKED  +' + C.rosterBonus, false, 1200);
      DB.audio.play('roster');
    }

    pending = window.setTimeout(function () {
      if (state.timeLeft <= 0) { endRound(); return; }
      nextPrompt();
    }, 200);
  }

  function timeout() {
    if (state.phase !== 'play' || state.locked) return;
    state.locked = true;
    state.combo = 0;
    state.attempts += 1;
    UI.setStreak(0, 1);
    UI.pop('TOO SLOW', true);
    UI.toast('Out of time on that call', true, 1100);
    DB.audio.play('miss');

    var answer = state.prompt ? state.prompt.cards.findIndex(function (op) {
      return op.id === state.prompt.answerId;
    }) : -1;
    if (answer >= 0) UI.flagCard(answer, 'COACH PICK', true);

    pending = window.setTimeout(function () {
      if (state.timeLeft <= 0) { endRound(); return; }
      nextPrompt();
    }, 420);
  }

  /* ----------------------------------------------------------------- loop */
  function frame(ts) {
    rafId = window.requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var dt = Math.min(0.25, (ts - lastTs) / 1000);
    lastTs = ts;

    if (state.phase !== 'play') return;
    if (!state.armed || state.paused) return;

    state.timeLeft -= dt;
    if (!state.locked) state.decisionLeft -= dt;

    UI.setClock(state.timeLeft, C.roundSeconds);
    UI.setCallTimer(state.decisionLeft / state.decisionWindow);

    var wholeSecond = Math.ceil(state.timeLeft);
    if (wholeSecond <= 5 && wholeSecond >= 0 && wholeSecond !== state.lastTickSecond) {
      state.lastTickSecond = wholeSecond;
      DB.audio.play('tick');
      if (wholeSecond === 5) UI.toast('FINAL 5 SECONDS', true, 1200);
    }

    if (state.timeLeft <= 0) { endRound(); return; }
    if (!state.locked && state.decisionLeft <= 0) timeout();
  }

  function clearPending() {
    if (pending) { window.clearTimeout(pending); pending = null; }
  }

  /* ---------------------------------------------------------------- result */
  function tierFor(score) {
    var tiers = C.tiers;
    var chosen = tiers[0];
    for (var i = 0; i < tiers.length; i++) if (score >= tiers[i].min) chosen = tiers[i];
    return chosen;
  }

  function endRound() {
    if (state.phase !== 'play') return;
    clearPending();
    state.phase = 'result';
    state.locked = true;

    var accuracy = state.attempts ? Math.round((state.correct / state.attempts) * 100) : 0;
    state.run = {
      score: state.score,
      picks: state.correct,
      attempts: state.attempts,
      accuracy: accuracy,
      bestCombo: state.bestCombo,
      roster: state.picks.slice(),
      tier: tierFor(state.score),
      rank: state.score > 0 ? DB.board.rankOf(state.score) : null,
      saved: false,
      id: null,
      name: null
    };

    DB.audio.play('end');
    UI.renderResult(state.run);
    UI.show('result');
    UI.el('initials').value = '';
    UI.el('saveForm').classList.remove('is-saved');
    DB.app.onPhase('result');
  }

  var API = {
    state: state,
    start: start,
    attempt: attempt,
    frame: frame,
    endRound: endRound,

    phase: function () { return state.phase; },
    setPhase: function (name) {
      state.phase = name;
      if (name !== 'play') { clearPending(); clearCountdown(); state.armed = false; state.paused = false; }
    },

    pause: function (on) {
      state.paused = Boolean(on);
      return state.paused;
    },

    isPaused: function () { return state.paused; },

    isArmed: function () { return state.armed; },
    lastRun: function () { return state.run; },

    save: function (initials) {
      if (!state.run || state.run.saved) return state.run;
      var name = (initials || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
      if (name.length < 3) {
        UI.toast('Use 3 letters or numbers', true, 1800);
        return state.run;
      }
      var entry = DB.board.add({
        name: name,
        score: state.run.score,
        combo: state.run.bestCombo,
        acc: state.run.accuracy
      });
      state.run.saved = true;
      state.run.id = entry.id;
      state.run.name = name;
      state.run.rank = state.run.score > 0 ? DB.board.rankOf(state.run.score) : null;
      UI.renderResult(state.run);
      UI.toast('Saved as ' + name + (state.run.rank ? ' \u2014 rank #' + state.run.rank : ''), false, 2000);
      return state.run;
    },

    collectStray: function () {
      /* called when a round is abandoned (staff reset) */
      clearPending();
      state.locked = true;
    }
  };

  DB.game = API;
})(window.DraftBlitz);
