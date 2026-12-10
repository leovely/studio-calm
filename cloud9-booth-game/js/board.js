/* Skyline Draft Blitz — booth leaderboard (localStorage).
 * Runs are stored on this device only; nothing leaves the browser.
 * "SIM" entries are demo scores so an empty booth board still looks alive —
 * they are tagged in the UI and can be switched off in the staff menu. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  var MAX = 10;
  var mem = [];           // fallback when localStorage is unavailable
  var initialized = false;

  /* Demo scores (clearly tagged SIM in the UI). */
  var SEED = [
    { name: 'AVA', score: 6480, combo: 13, acc: 91, sim: true },
    { name: 'KO',  score: 5910, combo: 12, acc: 88, sim: true },
    { name: 'JET', score: 4730, combo: 10, acc: 84, sim: true },
    { name: 'MAX', score: 3980, combo: 9,  acc: 80, sim: true },
    { name: 'ZED', score: 3120, combo: 8,  acc: 77, sim: true },
    { name: 'RM9', score: 2240, combo: 6,  acc: 71, sim: true }
  ];

  var RIVALS = ['ACE', 'NOVA', 'KIRA', 'DUSK', 'PIX', 'ORB', 'TAZ', 'LUM'];

  function read() {
    try {
      var raw = localStorage.getItem(DB.config.storageKey);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.entries)) return null;
      return parsed;
    } catch (e) { return null; }
  }

  function write(entries) {
    mem = entries;
    try {
      localStorage.setItem(DB.config.storageKey, JSON.stringify({ v: 1, entries: entries }));
    } catch (e) { /* private mode: keep in memory for this session */ }
  }

  function now() { return Date.now(); }

  function sort(entries) {
    return entries.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (a.ts || 0) - (b.ts || 0);
    });
  }

  function seedEntries() {
    var t = now() - 1000 * 60 * 60;
    return SEED.map(function (s, i) {
      return {
        id: 'sim-' + i, name: s.name, score: s.score,
        combo: s.combo, acc: s.acc, sim: true, ts: t + i * 1000
      };
    });
  }

  var API = {
    init: function () {
      if (initialized) return mem;
      var data = read();
      if (!data) {
        var fresh = seedEntries();
        write(fresh);
        initialized = true;
        return fresh;
      }
      mem = sort(data.entries);
      initialized = true;
      return mem;
    },

    all: function () {
      if (!mem.length) API.init();
      return sort(mem.slice());
    },

    top: function (n) {
      return API.all().slice(0, n || MAX);
    },

    add: function (entry) {
      var entries = API.all();
      entry.id = 'run-' + now() + '-' + Math.floor(Math.random() * 999);
      entry.ts = now();
      entry.sim = false;
      entries.push(entry);
      entries = sort(entries);
      if (entries.length > MAX) {
        /* drop the weakest demo row first so a real run is never pushed out */
        var weakestSim = -1;
        for (var i = entries.length - 1; i >= 0; i--) {
          if (entries[i].sim) { weakestSim = i; break; }
        }
        if (weakestSim >= 0) entries.splice(weakestSim, 1);
      }
      write(entries.slice(0, MAX));
      return entry;
    },

    /* Rank of a score against the current board (1-based). */
    rankOf: function (score) {
      var entries = API.all();
      var better = entries.filter(function (e) { return e.score > score; }).length;
      return better + 1;
    },

    addSimRival: function () {
      var entries = API.all();
      /* Never put the same name on the board twice: a real booth board has one row
         per person, and a duplicate KIRA reads as a bug. */
      var used = entries.map(function (e) { return e.name; });
      var pool = RIVALS.filter(function (n) { return used.indexOf(n) < 0; });
      if (!pool.length) {
        pool = RIVALS.map(function (n) { return n + '-' + (2 + Math.floor(Math.random() * 8)); });
      }
      var name = pool[Math.floor(Math.random() * pool.length)];
      var base = 1800 + Math.floor(Math.random() * 4600);
      var entry = {
        id: 'sim-' + now(), name: name, score: base,
        combo: 5 + Math.floor(Math.random() * 9),
        acc: 66 + Math.floor(Math.random() * 26),
        sim: true, ts: now()
      };
      var entries = API.all();
      var sims = entries.filter(function (e) { return e.sim; });
      if (sims.length >= 6) {
        /* keep the demo board to six sample rows: replace the weakest one */
        var weakest = sims.reduce(function (a, b) { return b.score < a.score ? b : a; });
        entries = entries.filter(function (e) { return e !== weakest; });
      }
      entries = sort(entries.concat([entry]));
      write(entries.slice(0, MAX));
      return entry;
    },

    clear: function () {
      write([]);
      return [];
    },

    /* Empty the board, then put the sample SIM rows straight back: a cleared booth
       board must never be left almost empty, and "sample scores return on reload"
       has to be true without a reload. */
    clearAll: function () {
      try { localStorage.removeItem(DB.config.storageKey); } catch (e) {}
      mem = [];
      initialized = false;
      return API.init();
    },

    /* Put the six sample rows back without touching real runs. */
    reseed: function () {
      var real = API.all().filter(function (e) { return !e.sim; });
      write(sort(seedEntries().concat(real)).slice(0, MAX));
      return API.all();
    }
  };

  DB.board = API;
})(window.DraftBlitz);
