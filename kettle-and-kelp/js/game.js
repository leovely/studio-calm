/* Kettle & Kelp — game logic, layout, input and UI. */
(function (root) {
  'use strict';

  const D = root.KGData, A = root.KGArt, Snd = root.KGAudio;
  const { INGREDIENTS, RECIPES, GUESTS, DAYS, UPGRADES, SIZES } = D;

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const LAYOUT_H = () => (S.layout ? S.layout.h : 800);
  const lerp = (a, b, t) => a + (b - a) * t;
  const dist2 = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pickOne = (arr) => arr[(Math.random() * arr.length) | 0];

  const SAVE_KEY = 'kettle-and-kelp/v1';

  const S = {
    t: 0,
    state: 'title',
    started: false,
    day: 1,
    coins: 0,
    totalCoins: 0,
    cups: 0,
    perfects: 0,
    mood: 3,
    unlocked: ['salt', 'kelp', 'ginger', 'moonpetal', 'honey', 'citrus'],
    upgrades: { shelf: 0, stool: 0, kettle: 0, ledger: 0 },
    discovered: {},
    guestsLeft: 0,
    queue: [],
    front: null,
    brew: [],
    steep: { active: false, v: 0, speed: 1.0 },
    serve: null,
    particles: [],
    floats: [],
    spawnTimer: riteT(),
    dayEarned: 0,
    dayCups: 0,
    dayPerfect: 0,
    blink: 0,
    hint: 0,
    helpOpen: false,
    muted: false,
    overlay: null,
    best: 0,
    newRecipe: null,
    streak: 0,
    lastResult: null,
    tidePhase: 0,
    message: null,
    hits: [],
    actions: {},
    layout: null,
    backdrop: null,
    seedDay: 1
  };

  function riteT() { return 1.2; }

  /* ---------------- layout ---------------- */

  function layout() {
    const w = root.innerWidth, h = root.innerHeight;
    const pad = clamp(Math.min(w, h) * 0.022, 10, 26);
    const panelW = clamp(w * 0.375, 330, 560);
    const panelH = h - pad * 2;
    const panelX = w - pad - panelW;
    const sceneW = panelX - pad;
    const L = {
      w, h, pad, panelX, panelW, panelH, sceneW,
      s: clamp(Math.min(w, h) / 760, 0.62, 1.9),
      font: (px) => Math.round(clamp(px * clamp(Math.min(w, h) / 760, 0.7, 1.55), 9, 46))
    };
    L.panelY = pad;
    L.sceneH = h;
    L.counterY = h * 0.76;
    L.guestBase = L.counterY - h * 0.002;
    return L;
  }

  /* ---------------- save ---------------- */

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        day: S.day, coins: S.coins, totalCoins: S.totalCoins, cups: S.cups, perfects: S.perfects,
        unlocked: S.unlocked, upgrades: S.upgrades, discovered: S.discovered, best: S.best,
        muted: S.muted
      }));
    } catch (e) { /* private mode */ }
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }

  function applySave(d) {
    S.day = d.day || 1;
    S.coins = d.coins || 0;
    S.totalCoins = d.totalCoins || 0;
    S.cups = d.cups || 0;
    S.perfects = d.perfects || 0;
    S.unlocked = d.unlocked || S.unlocked;
    S.upgrades = Object.assign({ shelf: 0, stool: 0, kettle: 0, ledger: 0 }, d.upgrades || {});
    S.discovered = d.discovered || {};
    S.best = d.best || 0;
    S.muted = !!d.muted;
    Snd.setMuted(S.muted);
  }

  /* ---------------- text helpers ---------------- */

  const SERIF = 'Georgia, "Iowan Old Style", "Times New Roman", serif';
  const SANS = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  function text(ctx, str, x, y, o) {
    o = o || {};
    ctx.save();
    ctx.font = (o.italic ? 'italic ' : '') + (o.weight || '') + ' ' + (o.size || 14) + 'px ' + (o.font || SANS);
    ctx.fillStyle = o.color || A.PAL.ink;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'alphabetic';
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.maxWidth) {
      // shrink to fit
      let size = o.size || 14;
      while (ctx.measureText(str).width > o.maxWidth && size > 6) {
        size -= 1;
        ctx.font = (o.italic ? 'italic ' : '') + (o.weight || '') + ' ' + size + 'px ' + (o.font || SANS);
      }
    }
    ctx.fillText(str, x, y);
    ctx.restore();
  }

  function wrap(ctx, str, maxW, size, font) {
    ctx.save();
    ctx.font = size + 'px ' + (font || SANS);
    const words = str.split(' ');
    const lines = [];
    let line = '';
    for (const wd of words) {
      const test = line ? line + ' ' + wd : wd;
      if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = wd; }
      else line = test;
    }
    if (line) lines.push(line);
    ctx.restore();
    return lines;
  }

  function hit(x, y, w, h, id, data) {
    S.hits.push({ x, y, w, h, id, data });
  }

  function inside(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  /* ---------------- game setup ---------------- */

  function newSeason() {
    S.day = 1; S.coins = 0; S.totalCoins = 0; S.cups = 0; S.perfects = 0; S.mood = 3;
    S.unlocked = ['salt', 'kelp', 'ginger', 'moonpetal', 'honey', 'citrus'];
    S.upgrades = { shelf: 0, stool: 0, kettle: 0, ledger: 0 };
    S.discovered = {};
    startDay(1);
  }

  function dayConf(day) {
    if (day <= DAYS.length) return DAYS[day - 1];
    const last = DAYS[DAYS.length - 1];
    return { guests: Math.min(14, last.guests + Math.floor((day - DAYS.length) / 2)), patience: Math.max(0.55, last.patience - 0.01 * (day - DAYS.length)), jitter: Math.max(0.018, last.jitter - 0.001 * (day - DAYS.length)), label: 'Another day' };
  }

  function startDay(day) {
    S.day = day;
    const c = dayConf(day);
    S.guestsLeft = c.guests;
    S.queue = [];
    S.front = null;
    S.brew = [];
    S.serve = null;
    S.steep = { active: false, v: 0, speed: 1.0 };
    S.dayEarned = 0; S.dayCups = 0; S.dayPerfect = 0;
    S.mood = 3;
    S.streak = 0;
    S.spawnTimer = 0.6;
    S.state = 'dayIntro';
    S.introT = 0;
    S.hint = day === 1 ? 1 : 0;
    S.particles.length = 0;
    S.floats.length = 0;
  }

  const sizeFor = (g) => (g.size !== 'any' ? g.size : pickOne(['small', 'medium', 'medium', 'large']));
  const unlockedIngs = () => INGREDIENTS.filter((i) => S.unlocked.indexOf(i.id) >= 0);

  function makeOrder(g, conf) {
    const pool = unlockedIngs();
    const k = g.maxPick <= 2 ? 2 : (Math.random() < (S.day <= 2 ? 0.25 : 0.55) ? 3 : 2);
    const picks = [];
    let guard = 0;
    while (picks.length < k && guard < 60) {
      guard++;
      const c = pickOne(pool);
      if (picks.indexOf(c) < 0) picks.push(c);
    }
    let tx = 0, ty = 0;
    picks.forEach((p) => { tx += p.x; ty += p.y; });
    tx /= picks.length; ty /= picks.length;

    // a slight house bias so orders feel like characters, not random vectors
    const bias = {
      eel: { x: 0.15, y: -0.2 },
      starfish: { x: 0.05, y: 0.18 },
      whelk: { x: 0.0, y: -0.05 },
      jelly: { x: -0.05, y: 0.05 }
    }[g.id];
    if (bias) { tx += bias.x; ty += bias.y; }

    const j = conf.jitter;
    tx = clamp(tx + rnd(-j, j), -0.92, 0.92);
    ty = clamp(ty + rnd(-j, j), -0.92, 0.92);
    const len = Math.hypot(tx, ty);
    if (len > 0.95) { tx = tx / len * 0.95; ty = ty / len * 0.95; }

    const size = sizeFor(g);
    const bandW = clamp(0.20 - S.day * 0.006, 0.11, 0.20);
    const bandC = rnd(0.30, 0.74);

    return {
      guestId: g.id, guest: g,
      size,
      target: { x: tx, y: ty },
      band: { c: bandC, w: bandW },
      maxPick: g.maxPick,
      patienceMax: 33 * g.patience * conf.patience * (1 + S.upgrades.stool * 0.25),
      patience: 33 * g.patience * conf.patience * (1 + S.upgrades.stool * 0.25),
      greetLine: pickOne(g.greet),
      mood: 0,
      arrived: S.t,
      reaction: null
    };
  }

  function spawnGuest() {
    const conf = dayConf(S.day);
    const recent = S.queue.map((q) => q.guestId).concat(S.front ? [S.front.guestId] : []);
    let g = pickOne(GUESTS);
    let guard = 0;
    while (recent.indexOf(g.id) >= 0 && guard++ < 12) g = pickOne(GUESTS);
    const order = makeOrder(g, conf);
    S.guestsLeft--;
    if (!S.front) S.front = order;
    else S.queue.push(order);
    if (S.queue.length + (S.front ? 1 : 0) === 1) S.message = { text: order.greetLine, t: 0, life: 3.6 };
  }

  const capacity = () => 1 + 1 + S.upgrades.shelf; // counter + one waiting + upgrade
  const waiting = () => S.queue.length + (S.front ? 1 : 0);

  /* ---------------- brewing ---------------- */

  function brewPoint() {
    if (!S.brew.length) return null;
    let x = 0, y = 0;
    S.brew.forEach((i) => { x += i.x; y += i.y; });
    return { x: x / S.brew.length, y: y / S.brew.length };
  }

  function brewColor() {
    if (!S.brew.length) return '#8fb9a8';
    let r = 0, g = 0, b = 0;
    S.brew.forEach((i) => {
      const c = i.color;
      r += parseInt(c.slice(1, 3), 16);
      g += parseInt(c.slice(3, 5), 16);
      b += parseInt(c.slice(5, 7), 16);
    });
    const n = S.brew.length;
    return 'rgb(' + Math.round(r / n) + ',' + Math.round(g / n) + ',' + Math.round(b / n) + ')';
  }

  function recipeFor(ids) {
    const key = ids.slice().sort().join('+');
    return RECIPES.find((r) => r.set.slice().sort().join('+') === key) || null;
  }

  function addIngredient(ing) {
    if (S.state !== 'play' || !S.front || S.serve) return;
    if (S.brew.length >= Math.min(4, S.front.maxPick)) { Snd.buzz(); return; }
    if (S.brew.indexOf(ing) >= 0) {
      S.brew = S.brew.filter((i) => i !== ing);
      Snd.pick();
      return;
    }
    S.brew.push(ing);
    Snd.plop();
    const p = compassPos(ing.x, ing.y);
    burst(p.x, p.y, ing.color, 5, 40);
  }

  function startSteep() {
    if (!S.front || S.serve) return;
    if (!S.brew.length) { Snd.buzz(); return; }
    S.steep.active = true;
    S.steep.v = 0;
    S.steep.speed = 0.62 * (1 - S.upgrades.kettle * 0.16);
    Snd.pour();
  }

  function stopSteepAndServe() {
    if (!S.steep.active) return;
    S.steep.active = false;
    serve(S.steep.v);
  }

  function serve(steepVal) {
    const o = S.front;
    if (!o) return;
    const bp = brewPoint();
    if (!bp) return;
    const d = dist2(bp.x, bp.y, o.target.x, o.target.y);
    let fScore;
    if (d <= 0.10) fScore = 1;
    else if (d <= 0.20) fScore = 0.78;
    else if (d <= 0.34) fScore = 0.46;
    else fScore = 0.14;

    const inBand = Math.abs(steepVal - o.band.c) <= o.band.w / 2;
    const nearBand = Math.abs(steepVal - o.band.c) <= o.band.w;
    const sScore = inBand ? 1 : nearBand ? 0.55 : 0.18;

    const ids = S.brew.map((i) => i.id);
    const recipe = recipeFor(ids);
    const firstTime = recipe && !S.discovered[recipe.name];
    if (recipe) S.discovered[recipe.name] = (S.discovered[recipe.name] || 0) + 1;

    const sizeBase = SIZES[o.size].base;
    const quality = fScore * 0.62 + sScore * 0.38;
    let payout = Math.round(sizeBase * (0.45 + quality * 0.85) * o.guest.pay);
    if (recipe) payout += 3 + (S.upgrades.ledger ? 2 : 0);
    let streakBonus = 0;
    if (fScore === 1 && sScore === 1) {
      S.dayPerfect++; S.perfects++;
      S.streak++;
      streakBonus = Math.min(6, Math.max(0, (S.streak - 1)) * 2);
      payout += 4 + streakBonus;
    } else {
      S.streak = 0;
    }
    if (quality < 0.3) payout = Math.max(1, Math.round(payout * 0.6));

    S.coins += payout;
    S.totalCoins += payout;
    S.dayEarned += payout;
    S.dayCups++;
    S.cups++;

    const kind = fScore >= 0.78 && sScore >= 0.55 ? 'perfect' : (quality >= 0.45 ? 'ok' : 'bad');
    o.reaction = kind;
    o.reactionLine = pickOne(kind === 'perfect' ? o.guest.perfect : kind === 'ok' ? o.guest.ok : o.guest.bad);
    if (recipe) {
      o.recipeName = recipe.name;
      if (firstTime) { S.newRecipe = recipe; S.best = Math.max(S.best, payout); }
    }

    S.serve = { t: 0, payout, kind, d, steep: steepVal, recipe, color: brewColor(), streak: S.streak, cupY: 0 };
    const cx = layout().sceneW * 0.235, cy = layout().h * 0.575;
    burst(cx, cy, S.serve.color, 22, 120);
    S.floats.push({ x: cx, y: LAYOUT_H() * 0.500, text: '+' + payout, t: 0, color: kind === 'perfect' ? '#f2b544' : '#cdece5' });
    if (kind === 'perfect') Snd.chime(true); else if (kind === 'bad') Snd.buzz(); else Snd.chime(false);
    Snd.coin();
    save();
  }

  function finishService() {
    if (S.front && S.front.reaction) {
      if (S.front.reaction === 'bad') S.mood = Math.max(0, S.mood - 1);
    }
    S.front = S.queue.shift() || null;
    S.brew = [];
    S.serve = null;
    S.steep = { active: false, v: 0, speed: 1 };
    S.spawnTimer = 0.9;
    if (S.front) S.message = { text: S.front.greetLine, t: 0, life: 3.4 };
    if (S.guestsLeft <= 0 && !S.front && !S.queue.length) endDay();
  }

  function guestLeaves() {
    if (!S.front) return;
    const o = S.front;
    S.mood = Math.max(0, S.mood - 1);
    S.message = { text: pickOne(o.guest.left), t: 0, life: 3.2 };
    S.floats.push({ x: layout().sceneW * 0.235, y: layout().h * 0.58, text: 'left', t: 0, color: '#9fb3c4' });
    Snd.buzz();
    S.front = S.queue.shift() || null;
    S.brew = [];
    S.serve = null;
    S.steep = { active: false, v: 0, speed: 1 };
    S.spawnTimer = 1.0;
    if (S.front) S.message = { text: S.front.greetLine, t: 0, life: 3.0 };
    if (S.mood <= 0) endDay(true);
    else if (S.guestsLeft <= 0 && !S.front && !S.queue.length) endDay();
  }

  function endDay(closed) {
    if (S.state !== 'play') return;
    S.particles.length = 0;
    S.floats.length = 0;
    S.message = null;
    S.newRecipe = null;
    S.state = 'dayEnd';
    S.overlay = { t: 0, closed: !!closed };
    Snd.dayEnd();
    save();
  }

  /* ---------------- particles ---------------- */

  function burst(x, y, color, n, spread) {
    for (let i = 0; i < n; i++) {
      if (S.particles.length > 180) break;
      const a = Math.random() * Math.PI * 2;
      const sp = rnd(12, spread);
      S.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 12, life: rnd(0.4, 1.1), t: 0, color, r: rnd(1.4, 3.2) });
    }
  }

  function tickParticles(dt) {
    for (let i = S.particles.length - 1; i >= 0; i--) {
      const p = S.particles[i];
      p.t += dt;
      if (p.t > p.life) { S.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += 26 * dt; p.vx *= 0.98;
    }
    for (let i = S.floats.length - 1; i >= 0; i--) {
      const f = S.floats[i];
      f.t += dt;
      if (f.t > 1.5) S.floats.splice(i, 1);
    }
  }

  /* ---------------- compass ---------------- */

  function panelLayout() {
    const L = S.layout;
    const pad = 13 * L.s;
    const x = L.panelX, y = L.panelY, w = L.panelW, h = L.panelH;
    const innerX = x + pad, innerW = w - pad * 2;
    const headerH = 26 * L.s;
    const cardY = y + pad + headerH, cardH = clamp(54 * L.s, 44, 66);
    const footerH = 15 * L.s;
    const btnH = clamp(46 * L.s, 36, 58);
    const btnY = y + h - pad - footerH - btnH;
    const meterY = btnY - 24 * L.s;
    const statusH = 20 * L.s;
    const compassTop = cardY + cardH + 6 * L.s;
    const belowCompass = compassTop;

    let cellH = clamp(56 * L.s, 34, 100);
    let ingH = cellH * 2 + 6;
    const fixed = (compassTop - y) + statusH + ingH + (16 * L.s) + (meterY - 0) * 0 ;
    // height left for the compass
    const room = meterY - 22 * L.s - compassTop - statusH - ingH - 10 * L.s;
    let CS = clamp(Math.min(innerW * 0.96, room), 92, 360);
    if (CS < 150) {
      cellH = clamp(cellH - 14, 28, 100);
      ingH = cellH * 2 + 6;
      CS = clamp(Math.min(innerW * 0.96, meterY - 22 * L.s - compassTop - statusH - ingH - 10 * L.s), 92, 360);
    }
    const compass = { x: innerX + (innerW - CS) / 2, y: compassTop, w: CS, h: CS };
    const statusY = compassTop + CS + 4 * L.s;
    const bandTop = statusY + statusH;
    const ingTop = bandTop + Math.max(0, (meterY - 20 * L.s - bandTop - ingH) / 2);
    return { pad, x, y, w, h, innerX, innerW, headerH, cardY, cardH, btnY, btnH, meterY, compass, statusY, statusH, ingTop, cellH, ingH, footerH };
  }

  function compassRect() { return panelLayout().compass; }

  function compassPos(x, y) {
    const R = compassRect();
    const cx = R.x + R.w / 2, cy = R.y + R.h / 2;
    const rad = R.w * 0.40;
    return { x: cx + x * rad, y: cy - y * rad };
  }

  function drawCompass(ctx, o) {
    const R = compassRect();
    const cx = R.x + R.w / 2, cy = R.y + R.h / 2, rad = R.w * 0.40;
    const bp = brewPoint();

    ctx.save();
    // plate
    ctx.beginPath();
    ctx.arc(cx, cy, R.w * 0.52, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(cx, cy - rad * 0.2, rad * 0.1, cx, cy, R.w * 0.52);
    g.addColorStop(0, '#fbf3e2');
    g.addColorStop(1, '#e6d6ba');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,95,70,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // rings
    ctx.strokeStyle = 'rgba(120,95,70,0.28)';
    ctx.lineWidth = 1;
    [0.25, 0.5, 0.75, 1].forEach((r) => {
      ctx.beginPath(); ctx.arc(cx, cy, rad * r, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.beginPath(); ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad); ctx.stroke();

    // axis labels
    const fs = Math.max(9, R.w * 0.036);
    text(ctx, 'WARM', cx + rad - 2, cy - 5, { size: fs, color: '#a4674a', align: 'right' });
    text(ctx, 'COOL', cx - rad + 2, cy - 5, { size: fs, color: '#5d7f97' });
    text(ctx, 'SWEET', cx, cy - rad - 4, { size: fs, color: '#a4762f', align: 'center' });
    text(ctx, 'SAVOURY', cx, cy + rad + fs + 2, { size: fs, color: '#5c7a52', align: 'center' });

    if (!o) { ctx.restore(); return; }

    // target zone
    const tp = compassPos(o.target.x, o.target.y);
    const perfectR = rad * 0.10;
    ctx.fillStyle = 'rgba(226,112,95,0.16)';
    ctx.beginPath(); ctx.arc(tp.x, tp.y, perfectR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(226,112,95,0.85)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.arc(tp.x, tp.y, perfectR, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // target crosshair
    ctx.strokeStyle = 'rgba(226,112,95,0.9)';
    ctx.beginPath();
    ctx.moveTo(tp.x - 4, tp.y); ctx.lineTo(tp.x + 4, tp.y);
    ctx.moveTo(tp.x, tp.y - 4); ctx.lineTo(tp.x, tp.y + 4);
    ctx.stroke();

    // brew point
    if (bp) {
      const pp = compassPos(bp.x, bp.y);
      const col = brewColor();
      const d = dist2(bp.x, bp.y, o.target.x, o.target.y);
      ctx.strokeStyle = 'rgba(43,33,25,0.35)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([2, 4]);
      ctx.beginPath(); ctx.moveTo(pp.x, pp.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.shadowColor = col;
      ctx.shadowBlur = 18;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, rad * 0.055, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(43,33,25,0.6)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(pp.x, pp.y, rad * 0.055, 0, Math.PI * 2); ctx.stroke();

    }
    ctx.restore();
  }

  /* ---------------- draw: scene ---------------- */

  function drawScene(ctx, dt) {
    const L = S.layout;
    if (!S.backdrop) S.backdrop = A.makeBackdrop(L.w, L.h);
    ctx.drawImage(S.backdrop, 0, 0, L.w, L.h);
    A.drawWater(ctx, L.w, L.h, S.t, L.h * 0.455);

    // chimney smoke
    for (let i = 0; i < 5; i++) {
      const t = (S.t * 0.22 + i * 0.2) % 1;
      const sx = L.w * 0.293 + Math.sin(t * 4 + i) * L.w * 0.012 + t * L.w * 0.02;
      const sy = L.h * 0.428 - t * L.h * 0.11;
      ctx.globalAlpha = (1 - t) * 0.16;
      ctx.fillStyle = '#cfd8dc';
      ctx.beginPath(); ctx.arc(sx, sy, L.h * (0.008 + t * 0.018), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // warm kitchen glow
    const glow = ctx.createRadialGradient(L.w * 0.20, L.h * 0.62, 10, L.w * 0.20, L.h * 0.62, L.h * 0.42);
    glow.addColorStop(0, 'rgba(242,181,68,0.12)');
    glow.addColorStop(1, 'rgba(242,181,68,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, L.sceneW, L.h);

    const baseY = L.h * 0.762;
    const front = S.front;

    // waiting queue (behind, smaller)
    S.queue.forEach((q, i) => {
      const sc = L.h * 0.128;
      const x = L.sceneW * (0.615 + i * 0.095), y = L.h * 0.700 - sc * 0.34 - i * L.h * 0.004;
      A.guestShadow(ctx, x, L.h * 0.700, L.h * 0.13);
      ctx.globalAlpha = 0.95;
      A.drawGuest(ctx, q.guestId, x, y, sc, S.t + i * 1.7, q.mood);
      ctx.globalAlpha = 1;
    });

    // front guest
    if (front) {
      const gg = ctx.createRadialGradient(L.sceneW * 0.235, L.h * 0.645, 4, L.sceneW * 0.235, L.h * 0.645, L.h * 0.17);
      gg.addColorStop(0, 'rgba(242,200,120,0.16)');
      gg.addColorStop(1, 'rgba(242,200,120,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(L.sceneW * 0.06, L.h * 0.45, L.sceneW * 0.36, L.h * 0.30);
      A.guestShadow(ctx, L.sceneW * 0.235, L.h * 0.700, L.h * 0.19);
      const s = L.h * 0.185 * (front.guest.id === 'whelk' ? 1.14 : 1);
      const x = L.sceneW * 0.235, y = L.h * 0.700 - s * 0.30;
      A.drawGuest(ctx, front.guestId, x, y, s, S.t, front.mood);
      if (front.reaction && S.serve) {
        A.drawEmote(ctx, front.reaction, x, y - s * 0.78, s, S.serve.t);
      }
    }

    // the counter goes in front of everyone
    A.drawCounter(ctx, L.w, L.h);
    A.drawProps(ctx, L.w, L.h, S.t);

    // patience bars sit on the counter edge, so they read at a glance
    const barY = L.h * 0.724;
    if (front) {
      const pw = L.sceneW * 0.16, ph = Math.max(4, L.h * 0.0075);
      const px = L.sceneW * 0.235 - pw / 2;
      const frac = clamp(front.patience / front.patienceMax, 0, 1);
      ctx.fillStyle = 'rgba(6,14,18,0.62)';
      A.rr(ctx, px, barY, pw, ph, ph / 2); ctx.fill();
      ctx.fillStyle = frac > 0.5 ? '#7fd6c2' : frac > 0.25 ? '#f2b544' : '#e2705f';
      A.rr(ctx, px + 1, barY + 1, Math.max(2, (pw - 2) * frac), ph - 2, (ph - 2) / 2); ctx.fill();
    }
    S.queue.forEach((q, i) => {
      const pw = L.sceneW * 0.07, ph = Math.max(3, L.h * 0.006);
      const qx = L.sceneW * (0.615 + i * 0.095), px = qx - pw / 2;
      const frac = clamp(q.patience / q.patienceMax, 0, 1);
      ctx.fillStyle = 'rgba(6,14,18,0.55)';
      A.rr(ctx, px, barY + 2, pw, ph, ph / 2); ctx.fill();
      ctx.fillStyle = frac > 0.4 ? '#7fd6c2' : '#f2b544';
      A.rr(ctx, px + 1, barY + 3, Math.max(2, (pw - 2) * frac), ph - 2, (ph - 2) / 2); ctx.fill();
    });

    // kettle + cups on the counter
    const kx = L.sceneW * 0.845, ky = L.h * 0.700 - L.h * 0.030;
    A.drawKettle(ctx, kx, ky, L.h * 0.042, S.brew.length / 4, S.t, S.steep.active);
    A.drawCup(ctx, L.sceneW * 0.72, L.h * 0.700 - L.h * 0.018, L.h * 0.020, brewColor(), S.brew.length > 0);
    A.drawCup(ctx, L.sceneW * 0.755, L.h * 0.700 - L.h * 0.014, L.h * 0.016, brewColor(), false);
    if (S.brew.length || S.steep.active) {
      drawSteam(ctx, kx + L.h * 0.015, ky - L.h * 0.055, L.h * 0.045, S.steep.active ? 1.7 : 0.8);
    }

    // fireflies near the hut
    for (let i = 0; i < 12; i++) {
      const fx = L.sceneW * 0.06 + ((i * 97.3) % (L.sceneW * 0.72));
      const fy = L.h * 0.50 + Math.sin(S.t * 0.5 + i) * L.h * 0.05 + ((i * 53) % 100) / 100 * L.h * 0.16;
      ctx.globalAlpha = 0.18 + 0.22 * Math.sin(S.t * 2 + i * 1.7);
      ctx.fillStyle = '#f6e2a0';
      ctx.beginPath(); ctx.arc(fx + Math.sin(S.t * 0.7 + i) * 10, fy, 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    S.particles.forEach((p) => {
      const a = 1 - p.t / p.life;
      ctx.globalAlpha = a * 0.9;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.6 + a * 0.6), 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;

    S.floats.forEach((f) => {
      ctx.globalAlpha = Math.max(0, 1 - f.t / 1.5);
      text(ctx, f.text, f.x + 1.5, f.y - f.t * 40 + 1.5, { size: Math.max(14, L.h * 0.028), color: 'rgba(0,0,0,0.5)', align: 'center', weight: 'bold', font: SERIF });
      text(ctx, f.text, f.x, f.y - f.t * 40, { size: Math.max(14, L.h * 0.028), color: f.color, align: 'center', weight: 'bold', font: SERIF });
    });
    ctx.globalAlpha = 1;

    A.vignette(ctx, L.w, L.h);

    // day card
    text(ctx, 'DAY ' + S.day, L.pad + 4, L.pad + L.h * 0.030, { size: Math.max(10, L.h * 0.016), color: 'rgba(246,236,216,0.62)', weight: '700' });
    text(ctx, dayConf(S.day).label, L.pad + 4, L.pad + L.h * 0.058, { size: Math.max(15, L.h * 0.030), color: '#f6ecd8', font: SERIF, italic: true });

    // mood hearts
    for (let i = 0; i < 3; i++) {
      const hx = L.pad + 10 + i * L.h * 0.030, hy = L.h * 0.945;
      ctx.save();
      ctx.translate(hx, hy);
      const s2 = L.h * 0.011;
      ctx.beginPath();
      ctx.moveTo(0, s2 * 0.6);
      ctx.bezierCurveTo(-s2 * 1.6, -s2 * 0.6, -s2 * 0.5, -s2 * 1.8, 0, -s2 * 0.7);
      ctx.bezierCurveTo(s2 * 0.5, -s2 * 1.8, s2 * 1.6, -s2 * 0.6, 0, s2 * 0.6);
      ctx.fillStyle = i < S.mood ? '#e2705f' : 'rgba(246,236,216,0.20)';
      ctx.fill();
      ctx.restore();
    }

    text(ctx, (S.guestsLeft > 0 ? S.guestsLeft + ' more before the tide turns' : 'last orders'),
      L.sceneW - L.pad * 1.6, L.h * 0.952, { size: Math.max(10, L.h * 0.017), color: 'rgba(246,236,216,0.55)', align: 'right' });

    // message bubble
    if (S.message) {
      S.message.t += dt;
      if (S.message.t > S.message.life) S.message = null;
      else {
        const mx = L.sceneW * 0.775, my = L.h * 0.500;
        const maxW = Math.min(L.sceneW * 0.40, 300);
        const fs = Math.max(12, L.h * 0.020);
        const lines = wrap(ctx, S.message.text, maxW - 30, fs);
        const lineH = fs * 1.35;
        const bh = lines.length * lineH + 18;
        ctx.save();
        ctx.font = fs + 'px ' + SANS;
        let bw = 0;
        lines.forEach((l) => { bw = Math.max(bw, ctx.measureText(l).width); });
        ctx.restore();
        bw = Math.min(maxW, bw + 30);
        ctx.globalAlpha = Math.min(1, S.message.t * 6) * Math.min(1, (S.message.life - S.message.t) * 3);
        A.panel(ctx, mx - bw / 2, my - bh / 2, bw, bh, { fill: 'rgba(248,240,224,0.95)', r: 12, lw: 1.2 });
        lines.forEach((l, i) => {
          text(ctx, l, mx - bw / 2 + 15, my - bh / 2 + 16 + i * lineH + fs * 0.28, { size: fs, color: '#3b2c20' });
        });
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawSteam(ctx, x, y, size, intensity) {
    for (let i = 0; i < 7; i++) {
      const t = (S.t * 0.6 + i * 0.31) % 1;
      const yy = y - t * size * 2.4;
      const xx = x + Math.sin(t * 5 + i) * size * 0.42;
      ctx.globalAlpha = (1 - t) * 0.24 * intensity;
      ctx.fillStyle = '#f6ecd8';
      ctx.beginPath(); ctx.arc(xx, yy, size * (0.10 + t * 0.16), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- draw: panel ---------------- */

  function drawPanel(ctx, dt) {
    const L = S.layout;
    const P = panelLayout();
    const { x, y, w, h, innerX, innerW, pad } = P;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(247,238,222,0.98)', r: 16, lw: 1.4 });

    // header
    const hy = y + pad + P.headerH * 0.62;
    text(ctx, 'KETTLE & KELP', innerX, hy, { size: Math.max(10, 12 * L.s), color: '#8a6a4d', weight: '700' });
    const coinR = Math.max(7, 8.5 * L.s);
    const cxp = x + w - pad - 40 * L.s, cyp = hy - 4 * L.s;
    ctx.fillStyle = '#f2b544';
    ctx.beginPath(); ctx.arc(cxp, cyp, coinR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c07a17'; ctx.lineWidth = 1.1; ctx.stroke();
    text(ctx, 'K', cxp, cyp + 1, { size: coinR * 1.0, color: '#8a4a12', align: 'center', baseline: 'middle', weight: '700' });
    text(ctx, String(S.coins), cxp + coinR + 7, cyp + 1, { size: Math.max(13, 16 * L.s), color: '#3b2c20', weight: '700', baseline: 'middle' });

    // order card
    const o = S.front;
    A.panel(ctx, innerX, P.cardY, innerW, P.cardH, { fill: 'rgba(255,251,242,1)', r: 9, lw: 1, stroke: 'rgba(138,106,77,0.35)' });
    if (o) {
      const nfs = Math.max(14, 18 * L.s);
      text(ctx, o.guest.name, innerX + 11, P.cardY + P.cardH * 0.32, { size: nfs, color: '#2b2119', font: SERIF, weight: 'bold' });
      ctx.save();
      ctx.font = 'bold ' + nfs + 'px ' + SERIF;
      const nameW = ctx.measureText(o.guest.name).width;
      ctx.restore();
      text(ctx, o.guest.role, innerX + 11 + nameW + 9, P.cardY + P.cardH * 0.32, {
        size: Math.max(9, 10.5 * L.s), color: '#a08a72', italic: true
      });
      text(ctx, SIZES[o.size].label.toUpperCase(), innerX + innerW - 11, P.cardY + P.cardH * 0.32, {
        size: Math.max(9, 10 * L.s), color: '#8a6a4d', align: 'right', weight: '700'
      });
      const lo = Math.round((o.band.c - o.band.w / 2) * 100), hi = Math.round((o.band.c + o.band.w / 2) * 100);
      text(ctx, 'steep ' + lo + '–' + hi + '%', innerX + 11, P.cardY + P.cardH * 0.63, { size: Math.max(11, 12 * L.s), color: '#6b5540' });
      text(ctx, 'up to ' + Math.min(4, o.maxPick) + ' things', innerX + innerW - 11, P.cardY + P.cardH * 0.63, {
        size: Math.max(11, 12 * L.s), color: '#6b5540', align: 'right'
      });
      if (P.cardH > 50) text(ctx, 'land your tea inside the red ring', innerX + 11, P.cardY + P.cardH * 0.87, {
        size: Math.max(9, 10.5 * L.s), color: '#a08a72', italic: true
      });
    } else {
      text(ctx, 'Waiting for the tide…', innerX + 11, P.cardY + P.cardH * 0.55, { size: Math.max(12, 14 * L.s), color: '#8a6a4d', font: SERIF, italic: true });
    }

    // compass
    drawCompass(ctx, o);

    // status line under the compass
    const sy = P.statusY + P.statusH * 0.68;
    if (o && S.brew.length) {
      const bp2 = brewPoint();
      const d2 = bp2 ? dist2(bp2.x, bp2.y, o.target.x, o.target.y) : 2;
      const word = d2 <= 0.10 ? 'perfect' : d2 <= 0.20 ? 'close' : d2 <= 0.34 ? 'loose' : 'far off';
      const wcol = d2 <= 0.10 ? '#3f7d55' : d2 <= 0.20 ? '#7d7a34' : d2 <= 0.34 ? '#a4762f' : '#a8503f';
      const rx = recipeFor(S.brew.map((i) => i.id));
      const left = rx ? '“' + rx.name + '”' : S.brew.map((i) => i.short).join(' + ');
      text(ctx, left, innerX + 2, sy, { size: Math.max(10, 11 * L.s), color: rx ? '#2f7d7a' : '#6b5540', italic: !!rx, font: rx ? SERIF : SANS, maxWidth: innerW * 0.62 });
      text(ctx, word, x + w - pad, sy, { size: Math.max(10, 11 * L.s), color: wcol, align: 'right', weight: '700' });
    } else if (o && S.hint && S.cups === 0) {
      ctx.save();
      ctx.globalAlpha = 0.6 + 0.35 * Math.sin(S.t * 3);
      text(ctx, 'pick two jars, then land the dot in the ring', innerX + innerW / 2, sy, { size: Math.max(10, 11 * L.s), color: '#c07a17', align: 'center', weight: '700' });
      ctx.restore();
    } else if (o) {
      text(ctx, 'choose from the shelf below', innerX + innerW / 2, sy, { size: Math.max(10, 11 * L.s), color: '#a08a72', align: 'center' });
    }
    if (S.streak >= 2) {
      text(ctx, S.streak + ' in a row', innerX + 2, sy - P.statusH * 0.95, { size: Math.max(9, 10 * L.s), color: '#c07a17', weight: '700' });
    }

    // shelf
    const cols = 6;
    const cellW = innerW / cols;
    const cellH = P.cellH;
    INGREDIENTS.forEach((ing, i) => {
      const cx0 = innerX + (i % cols) * cellW;
      const cy0 = P.ingTop + Math.floor(i / cols) * cellH;
      const locked = S.unlocked.indexOf(ing.id) < 0;
      const chosen = S.brew.indexOf(ing) >= 0;
      const rect = { x: cx0 + 3, y: cy0 + 2, w: cellW - 6, h: cellH - 5 };
      if (chosen) {
        A.rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
        ctx.fillStyle = 'rgba(127,214,194,0.28)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(47,125,122,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (locked) {
        A.rr(ctx, rect.x, rect.y, rect.w, rect.h, 8);
        ctx.fillStyle = 'rgba(120,100,80,0.06)';
        ctx.fill();
      }
      ctx.globalAlpha = locked ? 0.22 : 1;
      const iconR = Math.min(cellW, cellH * 1.35) * 0.36;
      A.drawIngredient(ctx, ing, cx0 + cellW / 2, cy0 + cellH * 0.40, iconR);
      ctx.globalAlpha = 1;
      text(ctx, ing.short, cx0 + cellW / 2, cy0 + cellH - 5 * L.s, {
        size: Math.max(8, 9.5 * L.s), color: chosen ? '#2f7d7a' : locked ? '#a08a72' : '#5b4632', align: 'center', weight: chosen ? '700' : '400'
      });
      if (!locked) hit(rect.x, rect.y, rect.w, rect.h, 'ing', ing);
    });

    // steep meter
    const mH = Math.max(7, 11 * L.s);
    const labW = 34 * L.s;
    const barX = innerX + labW, barW = innerW - labW;
    text(ctx, 'steep', innerX, P.meterY + mH * 0.95, { size: Math.max(8.5, 9.5 * L.s), color: '#a08a72' });
    A.rr(ctx, barX, P.meterY, barW, mH, mH / 2);
    ctx.fillStyle = 'rgba(120,100,80,0.13)';
    ctx.fill();
    if (o) {
      const bx = barX + barW * (o.band.c - o.band.w / 2);
      ctx.fillStyle = 'rgba(127,214,194,0.62)';
      A.rr(ctx, bx, P.meterY, barW * o.band.w, mH, mH / 2);
      ctx.fill();
      const vx = barX + barW * clamp(S.steep.v, 0, 1);
      ctx.fillStyle = S.steep.active ? '#e2705f' : '#5b4632';
      ctx.beginPath(); ctx.arc(vx, P.meterY + mH / 2, mH * 0.66, 0, Math.PI * 2); ctx.fill();
    }

    // buttons
    const canBrew = !!o && S.brew.length > 0 && !S.serve;
    const btnW = (innerW - 10) / 2;
    const b1 = { x: innerX, y: P.btnY, w: btnW, h: P.btnH };
    const b2 = { x: innerX + btnW + 10, y: P.btnY, w: btnW, h: P.btnH };

    const drawBtn = (b, label, sub, enabled, accent, id) => {
      A.rr(ctx, b.x, b.y, b.w, b.h, 9);
      ctx.fillStyle = enabled ? accent : 'rgba(120,100,80,0.10)';
      ctx.fill();
      if (enabled) {
        ctx.strokeStyle = 'rgba(43,33,25,0.20)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      text(ctx, label, b.x + b.w / 2, b.y + b.h * (sub ? 0.45 : 0.58), {
        size: Math.max(12, 14 * L.s), color: enabled ? '#2b2119' : 'rgba(90,74,58,0.5)', align: 'center', weight: '700'
      });
      if (sub) text(ctx, sub, b.x + b.w / 2, b.y + b.h * 0.75, {
        size: Math.max(9, 10 * L.s), color: enabled ? 'rgba(43,33,25,0.60)' : 'rgba(90,74,58,0.38)', align: 'center'
      });
      if (enabled) hit(b.x, b.y, b.w, b.h, id);
    };

    if (S.steep.active) {
      drawBtn(b1, 'POUR NOW', 'space', true, '#f2b544', 'stop');
      drawBtn(b2, '—', '', false, '#e8dcc6', 'none');
    } else {
      drawBtn(b1, 'STEEP', canBrew ? 'space' : 'pick an ingredient', canBrew, '#f2b544', 'steep');
      if (S.brew.length) drawBtn(b2, 'CLEAR', 'empty kettle', true, '#e8dcc6', 'clear');
      else drawBtn(b2, 'HOW TO', 'how to play', true, '#e8dcc6', 'help');
    }

    // footer
    const fy = y + h - pad * 0.7;
    const footTxt = L.w < 1150 ? '1–6 · space · H · M' : '1–6 pick · space steep · H help · M sound';
    text(ctx, footTxt, innerX, fy, { size: Math.max(8.5, 9.5 * L.s), color: 'rgba(138,106,77,0.7)' });
    text(ctx, Object.keys(S.discovered).length + '/' + RECIPES.length + ' recipes', x + w - pad, fy, {
      size: Math.max(8.5, 9.5 * L.s), color: 'rgba(138,106,77,0.7)', align: 'right'
    });
  }

  /* ---------------- overlays ---------------- */

  function drawTitle(ctx) {
    const L = S.layout;
    const w = L.w, h = L.h;
    if (!S.backdrop) S.backdrop = A.makeBackdrop(w, h);
    ctx.drawImage(S.backdrop, 0, 0, w, h);
    A.drawWater(ctx, w, h, S.t, h * 0.455);

    // even wash, then a soft light over the tea house so it stays the subject
    ctx.fillStyle = 'rgba(4,12,17,0.52)';
    ctx.fillRect(0, 0, w, h);
    const warm = ctx.createRadialGradient(w * 0.20, h * 0.60, h * 0.02, w * 0.20, h * 0.60, w * 0.34);
    warm.addColorStop(0, 'rgba(242,181,68,0.16)');
    warm.addColorStop(0.55, 'rgba(242,181,68,0.05)');
    warm.addColorStop(1, 'rgba(242,181,68,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, w * 0.6, h);
    const rightVeil = ctx.createLinearGradient(w * 0.48, 0, w, 0);
    rightVeil.addColorStop(0, 'rgba(3,9,13,0)');
    rightVeil.addColorStop(0.45, 'rgba(3,9,13,0.22)');
    rightVeil.addColorStop(1, 'rgba(3,9,13,0.42)');
    ctx.fillStyle = rightVeil;
    ctx.fillRect(w * 0.48, 0, w * 0.52, h);

    const x0 = w * 0.455;
    const titleSize = clamp(h * 0.098, 40, 108);

    // warm glow behind the title
    const gl = ctx.createRadialGradient(x0 + w * 0.12, h * 0.30, 10, x0 + w * 0.12, h * 0.30, w * 0.30);
    gl.addColorStop(0, 'rgba(242,181,68,0.16)');
    gl.addColorStop(1, 'rgba(242,181,68,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(x0 - w * 0.1, 0, w * 0.6, h);

    text(ctx, 'KETTLE', x0, h * 0.255, { size: titleSize, color: '#f8f0dc', font: SERIF, weight: 'bold' });
    text(ctx, '& KELP', x0, h * 0.255 + titleSize * 0.90, { size: titleSize, color: '#f2b544', font: SERIF, italic: true, weight: 'bold' });
    text(ctx, 'a tidepool tea house', x0 + 4, h * 0.255 + titleSize * 1.30, {
      size: clamp(h * 0.026, 12, 26), color: 'rgba(242,225,196,0.82)', italic: true, font: SERIF
    });

    const body = 'Brew tea by flavour, not by recipe. Read each guest\'s taste on the compass, stop the steep in time, and keep the little shop open through twelve tides.';
    const bs = clamp(h * 0.0205, 12, 20);
    const lines = wrap(ctx, body, Math.min(w * 0.50, 620), bs);
    lines.forEach((l, i) => {
      text(ctx, l, x0 + 4, h * 0.545 + i * bs * 1.5, { size: bs, color: 'rgba(240,232,214,0.80)' });
    });

    const bw = clamp(w * 0.20, 210, 300), bh = clamp(h * 0.070, 46, 64);
    const bx = x0 + 4, by = h * 0.545 + lines.length * bs * 1.5 + h * 0.035;
    ctx.save();
    A.rr(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = '#f2b544';
    ctx.fill();
    ctx.restore();
    const hasSave = !!load();
    text(ctx, hasSave ? 'CONTINUE' : 'OPEN THE TEA HOUSE', bx + bw / 2, by + bh * 0.60, {
      size: clamp(h * 0.021, 12, 18), color: '#3b2c20', align: 'center', weight: '700'
    });
    hit(bx, by, bw, bh, 'start');

    if (hasSave) {
      const sw = clamp(w * 0.135, 120, 180), sh = bh * 0.66;
      const sx = bx + bw + 14, sy2 = by + (bh - sh) / 2;
      ctx.save();
      A.rr(ctx, sx, sy2, sw, sh, 9);
      ctx.fillStyle = 'rgba(246,236,216,0.14)';
      ctx.fill();
      ctx.restore();
      text(ctx, 'start over', sx + sw / 2, sy2 + sh * 0.62, { size: clamp(h * 0.016, 10, 14), color: 'rgba(240,232,214,0.8)', align: 'center' });
      hit(sx, sy2, sw, sh, 'restart');
    }

    text(ctx, 'mouse + keyboard · sound on · OpenGame Game Jam #1', x0 + 4, h * 0.945, {
      size: clamp(h * 0.016, 10, 14), color: 'rgba(240,232,214,0.42)'
    });
    text(ctx, 'press H in the shop for how to play', x0 + 4, h * 0.965, {
      size: clamp(h * 0.014, 9, 12), color: 'rgba(240,232,214,0.28)'
    });
  }

  function drawDayIntro(ctx, dt) {
    drawPlay(ctx, dt);
    const L = S.layout;
    const a = Math.min(1, S.introT * 2) * Math.min(1, (2.6 - S.introT) * 1.4);
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = 'rgba(6,16,22,0.55)';
    ctx.fillRect(0, 0, L.w, L.h);
    text(ctx, 'DAY ' + S.day, L.w / 2, L.h * 0.44, { size: clamp(L.h * 0.05, 22, 52), color: 'rgba(242,225,196,0.7)', align: 'center', weight: '600' });
    text(ctx, dayConf(S.day).label, L.w / 2, L.h * 0.53, { size: clamp(L.h * 0.085, 34, 100), color: '#f8f0dc', align: 'center', font: SERIF, italic: true });
    ctx.globalAlpha = 1;
  }

  function drawDayEnd(ctx) {
    const L = S.layout;
    ctx.fillStyle = 'rgba(5,14,19,0.72)';
    ctx.fillRect(0, 0, L.w, L.h);
    const w = clamp(L.w * 0.62, 380, 780), h = clamp(L.h * 0.74, 380, 620);
    const x = (L.w - w) / 2, y = (L.h - h) / 2;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(247,238,222,0.98)', r: 18 });

    text(ctx, S.overlay.closed ? 'The tide came in early' : "Tide's out", x + w / 2, y + 52, {
      size: clamp(L.h * 0.045, 22, 40), color: '#2b2119', align: 'center', font: SERIF, italic: true
    });
    text(ctx, 'DAY ' + S.day + ' · ' + dayConf(S.day).label, x + w / 2, y + 78, {
      size: clamp(L.h * 0.018, 10, 15), color: '#8a6a4d', align: 'center', weight: '600'
    });

    const stats = [
      [S.dayCups === 1 ? 'cup served' : 'cups served', S.dayCups],
      ['perfect cups', S.dayPerfect],
      ['coins tonight', S.dayEarned],
      ['coins in the tin', S.coins]
    ];
    const cx = x + w / 2;
    stats.forEach((st, i) => {
      const yy = y + 116 + i * 38;
      text(ctx, st[0], cx - 20, yy, { size: clamp(L.h * 0.02, 11, 17), color: '#6b5540', align: 'right' });
      text(ctx, String(st[1]), cx + 20, yy, { size: clamp(L.h * 0.026, 13, 22), color: '#2b2119', align: 'left', weight: '700' });
    });

    // shop
    const shopY = y + 116 + stats.length * 38 + 14;
    text(ctx, 'the shop', cx, shopY, { size: clamp(L.h * 0.019, 10, 15), color: '#8a6a4d', align: 'center', weight: '700' });

    const items = [];
    const nextIng = INGREDIENTS.find((i) => S.unlocked.indexOf(i.id) < 0);
    if (nextIng) items.push({ id: 'buy-ing', label: nextIng.name, cost: nextIng.cost, note: 'new ingredient', ing: nextIng });
    UPGRADES.forEach((u) => {
      if (S.upgrades[u.id] < u.max) items.push({ id: 'buy-' + u.id, label: u.name, cost: u.cost, note: u.desc, up: u });
    });

    const cols = 2;
    const cw = (w - 64) / cols, ch = 46;
    items.slice(0, 6).forEach((it, i) => {
      const ix = x + 32 + (i % cols) * cw, iy = shopY + 14 + Math.floor(i / cols) * (ch + 8);
      const affordable = S.coins >= it.cost;
      ctx.save();
      A.rr(ctx, ix, iy, cw - 10, ch, 8);
      ctx.fillStyle = affordable ? 'rgba(127,214,194,0.22)' : 'rgba(120,100,80,0.10)';
      ctx.fill();
      ctx.restore();
      if (it.ing) A.drawIngredient(ctx, it.ing, ix + 22, iy + ch / 2, 13);
      text(ctx, it.label, ix + (it.ing ? 44 : 12), iy + ch * 0.42, { size: clamp(L.h * 0.019, 11, 15), color: '#2b2119', weight: '700', maxWidth: cw - 110 });
      text(ctx, it.note, ix + (it.ing ? 44 : 12), iy + ch * 0.74, { size: clamp(L.h * 0.015, 9, 12), color: '#7a6550', maxWidth: cw - 110 });
      text(ctx, it.cost + ' K', ix + cw - 24, iy + ch * 0.58, { size: clamp(L.h * 0.018, 10, 14), color: affordable ? '#2f7d7a' : '#a08a72', align: 'right', weight: '700' });
      if (affordable) hit(ix, iy, cw - 10, ch, 'buy', it);
    });

    // continue button
    const bw = clamp(w * 0.46, 200, 320), bh = clamp(L.h * 0.062, 44, 62);
    const bx = cx - bw / 2, by = y + h - bh - 22;
    ctx.save();
    A.rr(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = '#f2b544';
    ctx.fill();
    ctx.restore();
    const last = S.day >= DAYS.length;
    text(ctx, last ? 'CLOSE FOR THE SEASON' : 'OPEN TOMORROW', cx, by + bh * 0.61, { size: clamp(L.h * 0.021, 12, 18), color: '#3b2c20', align: 'center', weight: '700' });
    hit(bx, by, bw, bh, 'nextday');

    // guide link
    text(ctx, 'field guide (' + Object.keys(S.discovered).length + '/' + RECIPES.length + ')', x + 24, y + h - 12, {
      size: clamp(L.h * 0.016, 10, 13), color: '#8a6a4d'
    });
    hit(x + 16, y + h - 30, 190, 28, 'guide');
  }

  function drawSeasonEnd(ctx) {
    const L = S.layout;
    ctx.fillStyle = 'rgba(5,14,19,0.82)';
    ctx.fillRect(0, 0, L.w, L.h);
    const w = clamp(L.w * 0.56, 360, 680), h = clamp(L.h * 0.56, 330, 470);
    const x = (L.w - w) / 2, y = (L.h - h) / 2;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(247,238,222,0.99)', r: 16 });
    const cx = x + w / 2;

    text(ctx, 'SEASON COMPLETE', cx, y + 38, { size: clamp(L.h * 0.018, 10, 14), color: '#8a6a4d', align: 'center', weight: '700' });

    // seal
    const sy = y + h * 0.235, sr = clamp(h * 0.105, 30, 50);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, sy, sr, 0, Math.PI * 2);
    const sg = ctx.createRadialGradient(cx, sy - sr * 0.3, 2, cx, sy, sr);
    sg.addColorStop(0, '#f6d68a');
    sg.addColorStop(1, '#d9a04a');
    ctx.fillStyle = sg; ctx.fill();
    ctx.strokeStyle = 'rgba(120,80,30,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(120,80,30,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, sy, sr * 0.80, 0, Math.PI * 2); ctx.stroke();
    A.drawCup(ctx, cx, sy - sr * 0.06, sr * 0.36, '#c98f3f', true);
    ctx.restore();

    const rank = S.totalCoins > 520 ? 'Harbour legend' : S.totalCoins > 380 ? 'A steady hand' : S.totalCoins > 240 ? 'Good honest tea' : 'The shop stayed open';
    text(ctx, rank, cx, sy + sr + clamp(L.h * 0.055, 26, 42), { size: clamp(L.h * 0.048, 22, 38), color: '#2b2119', align: 'center', font: SERIF, italic: true });

    const counts = {};
    Object.keys(S.discovered).forEach((k) => { counts[k] = S.discovered[k]; });
    const fav = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];

    const statY = y + h * 0.60;
    const stats = [[String(S.cups), 'cups'], [String(S.perfects), 'perfect'], [String(S.totalCoins), 'coins'], [Object.keys(S.discovered).length + '/' + RECIPES.length, 'recipes']];
    const colW = w / 4;
    stats.forEach((st, i) => {
      const sx = x + colW * i + colW / 2;
      text(ctx, st[0], sx, statY, { size: clamp(L.h * 0.030, 15, 24), color: '#2b2119', align: 'center', weight: '700', font: SERIF });
      text(ctx, st[1], sx, statY + clamp(L.h * 0.024, 14, 20), { size: clamp(L.h * 0.016, 9, 13), color: '#8a6a4d', align: 'center' });
    });
    if (fav) {
      text(ctx, 'most poured: ' + fav, cx, statY + clamp(L.h * 0.065, 34, 54), {
        size: clamp(L.h * 0.018, 10, 14), color: '#6b5540', align: 'center', italic: true, font: SERIF
      });
    }

    const bw = clamp(w * 0.5, 200, 300), bh = 48;
    const bx = cx - bw / 2, by = y + h - bh - 26;
    ctx.save(); A.rr(ctx, bx, by, bw, bh, 10); ctx.fillStyle = '#f2b544'; ctx.fill(); ctx.restore();
    text(ctx, 'KEEP THE LIGHTS ON', cx, by + 30, { size: clamp(L.h * 0.019, 11, 16), color: '#3b2c20', align: 'center', weight: '700' });
    hit(bx, by, bw, bh, 'keepgoing');
    text(ctx, 'field guide', x + 22, y + h - 14, { size: clamp(L.h * 0.015, 9, 12), color: '#8a6a4d' });
    hit(x + 14, y + h - 32, 130, 26, 'guide');
  }

  function drawGuide(ctx) {
    const L = S.layout;
    ctx.fillStyle = 'rgba(5,14,19,0.78)';
    ctx.fillRect(0, 0, L.w, L.h);
    const w = clamp(L.w * 0.78, 420, 980), h = clamp(L.h * 0.8, 400, 700);
    const x = (L.w - w) / 2, y = (L.h - h) / 2;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(247,238,222,0.99)', r: 16 });
    text(ctx, 'The field guide', x + 26, y + 44, { size: clamp(L.h * 0.034, 18, 30), color: '#2b2119', font: SERIF, italic: true });
    const found = Object.keys(S.discovered).length;
    text(ctx, found + ' of ' + RECIPES.length + ' recipes brewed', x + w - 26, y + 44, { size: clamp(L.h * 0.018, 10, 14), color: '#8a6a4d', align: 'right' });

    const cols = w > 700 ? 3 : 2;
    const cw = (w - 52) / cols;
    const ch = Math.min(74, (h - 150) / Math.ceil(RECIPES.length / cols));
    RECIPES.forEach((r, i) => {
      const gx = x + 26 + (i % cols) * cw;
      const gy = y + 68 + Math.floor(i / cols) * ch;
      const known = !!S.discovered[r.name];
      ctx.save();
      A.rr(ctx, gx + 2, gy + 2, cw - 8, ch - 8, 8);
      ctx.fillStyle = known ? 'rgba(255,250,240,0.9)' : 'rgba(120,100,80,0.08)';
      ctx.fill();
      ctx.restore();
      const icons = r.set.map((id) => INGREDIENTS.find((n) => n.id === id)).filter(Boolean);
      icons.forEach((ing, k) => {
        ctx.globalAlpha = known ? 1 : 0.25;
        A.drawIngredient(ctx, ing, gx + 18 + k * 24, gy + 22, 9);
        ctx.globalAlpha = 1;
      });
      text(ctx, known ? r.name : '· · · · ·', gx + 12, gy + ch - 22, {
        size: clamp(L.h * 0.017, 10, 14), color: known ? '#2b2119' : '#a08a72', weight: '600', maxWidth: cw - 24
      });
      if (known) text(ctx, r.set.length + ' things · brewed ' + S.discovered[r.name] + '×', gx + 12, gy + ch - 9, {
        size: clamp(L.h * 0.014, 8.5, 11), color: '#8a6a4d', maxWidth: cw - 24
      });
    });

    const bw = 170, bh = 40;
    const bx = x + w / 2 - bw / 2, by = y + h - bh - 14;
    ctx.save(); A.rr(ctx, bx, by, bw, bh, 8); ctx.fillStyle = 'rgba(120,100,80,0.14)'; ctx.fill(); ctx.restore();
    text(ctx, 'BACK', x + w / 2, by + 26, { size: 13, color: '#4a3a2c', align: 'center', weight: '700' });
    hit(bx, by, bw, bh, 'closeguide');
  }

  function drawHelp(ctx) {
    const L = S.layout;
    ctx.fillStyle = 'rgba(5,14,19,0.74)';
    ctx.fillRect(0, 0, L.w, L.h);
    const w = clamp(L.w * 0.62, 380, 760), h = clamp(L.h * 0.7, 360, 600);
    const x = (L.w - w) / 2, y = (L.h - h) / 2;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(247,238,222,0.99)', r: 16 });
    text(ctx, 'How to brew', x + 26, y + 46, { size: clamp(L.h * 0.032, 18, 28), color: '#2b2119', font: SERIF, italic: true });
    const lines = [
      ['1 · Read the order', 'Each guest wants a flavour. The ring on the compass is where their tea should land.'],
      ['2 · Pick ingredients', 'Click the shelf (or keys 1–6). The dot on the compass moves to the average of what you chose. Two or three is usually enough.'],
      ['3 · Steep it right', 'Press STEEP (or space) and press again inside the green zone. Too long and it turns bitter.'],
      ['4 · Serve and learn', 'Close counts. Exact cups pay more, and named recipes pay a bonus — they fill the field guide.'],
      ['Keep the mood', 'Three guests walking out and the tide closes the shop for the day.']
    ];
    let yy = y + 88;
    const subSize = clamp(L.h * 0.0175, 10, 14);
    lines.forEach((l) => {
      text(ctx, l[0], x + 26, yy, { size: clamp(L.h * 0.019, 11, 15), color: '#2b2119', weight: '700' });
      const sub = wrap(ctx, l[1], w - 60, subSize);
      sub.forEach((s2, k) => text(ctx, s2, x + 26, yy + subSize + 6 + k * subSize * 1.35, { size: subSize, color: '#5b4632' }));
      yy += subSize + 10 + sub.length * subSize * 1.35 + clamp(h * 0.022, 10, 20);
    });
    const bw = 160, bh = 40;
    const bx = x + w / 2 - bw / 2, by = y + h - bh - 14;
    ctx.save(); A.rr(ctx, bx, by, bw, bh, 8); ctx.fillStyle = 'rgba(120,100,80,0.14)'; ctx.fill(); ctx.restore();
    text(ctx, 'GOT IT', x + w / 2, by + 26, { size: 13, color: '#4a3a2c', align: 'center', weight: '700' });
    hit(bx, by, bw, bh, 'closehelp');
  }

  function drawNewRecipe(ctx) {
    if (!S.newRecipe) return;
    const L = S.layout;
    const r = S.newRecipe;
    const w = clamp(L.sceneW * 0.46, 260, 400), h = 112;
    const x = (L.sceneW - w) / 2, y = L.h * 0.085;
    ctx.save();
    ctx.globalAlpha = 0.97;
    A.panel(ctx, x, y, w, h, { fill: 'rgba(255,250,240,0.98)', r: 12, stroke: 'rgba(138,106,77,0.6)' });
    text(ctx, 'NEW RECIPE', x + w / 2, y + 26, { size: 11, color: '#8a6a4d', align: 'center', weight: '700' });
    text(ctx, r.name, x + w / 2, y + 56, { size: clamp(L.h * 0.028, 16, 24), color: '#2b2119', align: 'center', font: SERIF, italic: true });
    text(ctx, r.line, x + w / 2, y + 84, { size: clamp(L.h * 0.017, 10, 13), color: '#6b5540', align: 'center' });
    ctx.restore();
    hit(x, y, w, h, 'closerecipe');
  }

  /* ---------------- update ---------------- */

  function update(dt) {
    S.t += dt;

    if (S.state === 'title') return;

    if (S.state === 'dayIntro') {
      S.introT += dt;
      if (S.introT > 2.6) { S.state = 'play'; S.message = null; }
      return;
    }

    if (S.state !== 'play') return;

    // spawn
    if (S.guestsLeft > 0 && waiting() < capacity()) {
      S.spawnTimer -= dt;
      if (S.spawnTimer <= 0) {
        spawnGuest();
        S.spawnTimer = rnd(2.2, 4.0);
      }
    }

    // patience
    if (S.front && !S.serve) {
      S.front.patience -= dt;
      if (S.front.patience <= 0) { guestLeaves(); return; }
    }
    S.queue.forEach((q) => {
      q.patience -= dt * 0.75;
    });
    for (let i = S.queue.length - 1; i >= 0; i--) {
      if (S.queue[i].patience <= 0) {
        S.message = { text: pickOne(S.queue[i].guest.left), t: 0, life: 2.6 };
        S.queue.splice(i, 1);
        S.mood = Math.max(0, S.mood - 1);
        if (S.mood <= 0) { endDay(true); return; }
      }
    }

    // steep meter
    if (S.steep.active) {
      S.steep.v += dt * S.steep.speed;
      if (S.steep.v >= 1) {
        S.steep.v = 1;
        S.steep.active = false;
        Snd.tick();
        serve(1);
      }
    }

    // service animation
    if (S.serve) {
      S.serve.t += dt;
      if (S.serve.t > 1.9) finishService();
    }

    tickParticles(dt);
    if (S.newRecipe) {
      S.newRecipe.t = (S.newRecipe.t || 0) + dt;
      if (S.newRecipe.t > 3.4) S.newRecipe = null;
    }
  }

  /* ---------------- input ---------------- */

  function pointerPos(e) {
    const c = S.canvas;
    const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function onDown(e) {
    Snd.resume();
    const p = pointerPos(e);
    for (let i = S.hits.length - 1; i >= 0; i--) {
      const hb = S.hits[i];
      if (inside(hb, p.x, p.y)) {
        doAction(hb);
        return;
      }
    }
    // clicking the scene: dismiss overlays
    if (S.helpOpen) { S.helpOpen = false; }
  }

  function doAction(hb) {
    switch (hb.id) {
      case 'start':
        Snd.resume();
        if (load()) { applySave(load()); startDay(S.day); }
        else newSeason();
        break;
      case 'restart':
        Snd.resume();
        try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
        newSeason();
        break;
      case 'ing':
        addIngredient(hb.data);
        break;
      case 'steep':
        startSteep();
        break;
      case 'stop':
        stopSteepAndServe();
        break;
      case 'clear':
        S.brew = [];
        Snd.pick();
        break;
      case 'help':
        S.helpOpen = true;
        break;
      case 'closehelp':
        S.helpOpen = false;
        break;
      case 'guide':
        S.prevState = S.state;
        S.overlay = S.overlay || {};
        S.showGuide = true;
        break;
      case 'closeguide':
        S.showGuide = false;
        break;
      case 'closerecipe':
        S.newRecipe = null;
        break;
      case 'nextday':
        if (S.day >= DAYS.length) {
          S.state = 'seasonEnd';
          save();
        } else {
          startDay(S.day + 1);
          save();
        }
        break;
      case 'keepgoing':
        startDay(S.day + 1);
        save();
        break;
      case 'buy':
        if (S.coins >= hb.data.cost) {
          S.coins -= hb.data.cost;
          if (hb.data.ing) {
            S.unlocked.push(hb.data.ing.id);
            S.message = { text: 'A new jar on the shelf: ' + hb.data.ing.name + '.', t: 0, life: 3 };
          } else {
            S.upgrades[hb.data.up.id]++;
          }
          Snd.coin();
          save();
        } else {
          Snd.buzz();
        }
        break;
    }
  }

  function onKey(e) {
    if (e.code === 'Space') {
      e.preventDefault();
      Snd.resume();
      if (S.state === 'title') { doAction({ id: load() ? 'start' : 'start' }); return; }
      if (S.state === 'dayIntro') { S.introT = 2.6; return; }
      if (S.steep.active) stopSteepAndServe();
      else if (S.front && S.brew.length) startSteep();
      return;
    }
    if (e.key === 'Escape') {
      S.helpOpen = false;
      S.showGuide = false;
      S.newRecipe = null;
      return;
    }
    if (e.key === 'h' || e.key === 'H') { S.helpOpen = !S.helpOpen; return; }
    if (e.key === 'm' || e.key === 'M') {
      S.muted = !S.muted;
      Snd.setMuted(S.muted);
      save();
      return;
    }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 6) {
      const pool = INGREDIENTS.filter((i) => S.unlocked.indexOf(i.id) >= 0);
      if (pool[n - 1]) addIngredient(pool[n - 1]);
    }
    if (e.key === 'g' || e.key === 'G') { S.showGuide = !S.showGuide; }
  }

  /* ---------------- frame ---------------- */

  function frame(now) {
    const dt = Math.min(0.05, (now - (S.last || now)) / 1000);
    S.last = now;
    const ctx = S.ctx;
    S.hits.length = 0;

    update(dt);

    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, S.layout.w, S.layout.h);

    if (S.state === 'title') {
      drawTitle(ctx);
    } else if (S.state === 'dayIntro') {
      drawDayIntro(ctx, dt);
    } else {
      drawPlay(ctx, dt);
    }

    if (S.showGuide) drawGuide(ctx);
    if (S.helpOpen) drawHelp(ctx);
    if (S.newRecipe) drawNewRecipe(ctx);

    root.requestAnimationFrame(frame);
  }

  function drawPlay(ctx, dt) {
    drawScene(ctx, dt);
    drawPanel(ctx, dt);

    if (S.state === 'dayEnd' && S.overlay) drawDayEnd(ctx);
    if (S.state === 'seasonEnd') drawSeasonEnd(ctx);

    // serve success flourish
    if (S.serve) {
      const L = S.layout;
      const t = Math.min(1, S.serve.t / 0.5);
      const x = L.sceneW * 0.72, y = L.h * 0.695;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = S.serve.kind === 'perfect' ? '#f2b544' : '#cdece5';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, 8 + t * 60, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
      const line = S.serve.kind === 'perfect' ? 'perfect cup' : S.serve.kind === 'ok' ? 'decent cup' : 'not quite';
      text(ctx, line, L.sceneW * 0.235 + 1.5, L.h * 0.470 + 1.5, {
        size: clamp(L.h * 0.026, 13, 22), align: 'center', color: 'rgba(0,0,0,0.45)', font: SERIF, italic: true, alpha: 1 - Math.max(0, S.serve.t - 1.2)
      });
      text(ctx, line, L.sceneW * 0.235, L.h * 0.470, {
        size: clamp(L.h * 0.026, 13, 22), align: 'center',
        color: S.serve.kind === 'perfect' ? '#f6d68a' : S.serve.kind === 'ok' ? '#cdece5' : '#e2a3a3',
        font: SERIF, italic: true, alpha: 1 - Math.max(0, S.serve.t - 1.2)
      });
    }
  }

  function resize() {
    const dpr = Math.min(2, root.devicePixelRatio || 1);
    const c = S.canvas;
    c.width = Math.floor(root.innerWidth * dpr);
    c.height = Math.floor(root.innerHeight * dpr);
    c.style.width = root.innerWidth + 'px';
    c.style.height = root.innerHeight + 'px';
    S.dpr = dpr;
    S.layout = layout();
    S.backdrop = null;
  }

  /* ---------------- boot ---------------- */

  function boot() {
    S.canvas = document.getElementById('game');
    S.ctx = S.canvas.getContext('2d', { alpha: false });
    S.layout = layout();
    resize();
    root.addEventListener('resize', resize);
    root.addEventListener('orientationchange', resize);
    S.canvas.addEventListener('pointerdown', onDown);
    root.addEventListener('keydown', onKey);
    root.addEventListener('blur', () => { S.last = null; });
    const saved = load();
    if (saved && saved.muted) S.muted = true;
    root.requestAnimationFrame(frame);
    // expose for tests
    root.KG = { S, serve, startDay, makeOrder, addIngredient, recipeFor, brewPoint, RECIPES, INGREDIENTS };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(window);
