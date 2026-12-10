/* Kettle & Kelp — vector art. Everything is drawn in code: no image files. */
(function (root) {
  'use strict';

  const PAL = {
    skyTop: '#0b1a26',
    skyMid: '#173543',
    skyLow: '#2d5a61',
    glow: '#e9a06b',
    moon: '#f8f2dc',
    sea: '#0b242b',
    seaLight: '#2f7d7a',
    foam: '#cdece5',
    rock: '#2a2e38',
    rockDark: '#1a1d25',
    moss: '#3d6b52',
    wood: '#6a4a34',
    woodLight: '#8d6647',
    woodDark: '#3d2a1e',
    paper: '#f6ecd8',
    ink: '#2b2119',
    amber: '#f2b544',
    coral: '#e2705f',
    mint: '#7fd6c2'
  };

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function panel(ctx, x, y, w, h, opts) {
    opts = opts || {};
    const r = opts.r == null ? 14 : opts.r;
    ctx.save();
    ctx.shadowColor = 'rgba(4,8,12,0.45)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = opts.fill || 'rgba(246,236,216,0.96)';
    ctx.fill();
    ctx.restore();
    if (opts.stroke !== false) {
      rr(ctx, x, y, w, h, r);
      ctx.strokeStyle = opts.stroke || 'rgba(43,33,25,0.35)';
      ctx.lineWidth = opts.lw || 2;
      ctx.stroke();
    }
    return { x, y, w, h };
  }

  /* ---------------- background ---------------- */

  function makeBackdrop(w, h) {
    const c = document.createElement('canvas');
    const s = Math.min(2, root.devicePixelRatio || 1);
    c.width = Math.max(1, Math.floor(w * s));
    c.height = Math.max(1, Math.floor(h * s));
    const ctx = c.getContext('2d');
    ctx.scale(s, s);

    const horizon = h * 0.455;
    const rockTop = h * 0.655;

    let seed = 11;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

    // ---- sky
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#081521');
    sky.addColorStop(0.45, '#12303e');
    sky.addColorStop(0.8, '#2b5560');
    sky.addColorStop(1, '#3c6b6c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon + 2);

    // warm afterglow on the water side
    const glow = ctx.createRadialGradient(w * 0.80, horizon * 1.02, 0, w * 0.80, horizon * 1.02, w * 0.6);
    glow.addColorStop(0, 'rgba(233,160,107,0.40)');
    glow.addColorStop(0.4, 'rgba(233,160,107,0.12)');
    glow.addColorStop(1, 'rgba(233,160,107,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, horizon * 1.4);

    // ---- stars
    for (let i = 0; i < 150; i++) {
      const x = rnd() * w;
      const y = rnd() * horizon * 0.9;
      const r = rnd() * 1.1 + 0.3;
      ctx.globalAlpha = (0.2 + rnd() * 0.7) * (1 - y / (horizon * 1.1));
      ctx.fillStyle = '#eaf4ff';
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // ---- moon
    const mx = w * 0.155, my = h * 0.135, mr = Math.max(26, h * 0.058);
    const halo = ctx.createRadialGradient(mx, my, mr * 0.7, mx, my, mr * 5);
    halo.addColorStop(0, 'rgba(248,242,220,0.20)');
    halo.addColorStop(0.5, 'rgba(248,242,220,0.06)');
    halo.addColorStop(1, 'rgba(248,242,220,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(mx, my, mr * 5, 0, Math.PI * 2); ctx.fill();
    const moonG = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.2, mx, my, mr);
    moonG.addColorStop(0, '#fffdf2');
    moonG.addColorStop(1, '#e9e2c6');
    ctx.fillStyle = moonG;
    ctx.beginPath(); ctx.arc(mx, my, mr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(206,196,170,0.4)';
    [[0.28, -0.26, 0.20], [-0.34, 0.16, 0.15], [0.04, 0.44, 0.12], [0.48, 0.26, 0.08], [-0.12, -0.5, 0.07]].forEach(([dx, dy, r]) => {
      ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, Math.PI * 2); ctx.fill();
    });

    // ---- distant hills (two layers)
    ctx.fillStyle = 'rgba(9,26,34,0.55)';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(0, horizon - h * 0.075);
    ctx.bezierCurveTo(w * 0.12, horizon - h * 0.115, w * 0.26, horizon - h * 0.03, w * 0.42, horizon - h * 0.06);
    ctx.bezierCurveTo(w * 0.60, horizon - h * 0.10, w * 0.76, horizon - h * 0.02, w, horizon - h * 0.065);
    ctx.lineTo(w, horizon);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(7,20,27,0.75)';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(0, horizon - h * 0.035);
    ctx.bezierCurveTo(w * 0.18, horizon - h * 0.062, w * 0.34, horizon - h * 0.012, w * 0.52, horizon - h * 0.030);
    ctx.bezierCurveTo(w * 0.7, horizon - h * 0.052, w * 0.86, horizon - h * 0.008, w, horizon - h * 0.028);
    ctx.lineTo(w, horizon);
    ctx.closePath();
    ctx.fill();

    // ---- lighthouse on the far point
    const lx = w * 0.905, lBase = horizon - h * 0.018, lh = h * 0.085;
    ctx.fillStyle = '#0d2630';
    ctx.beginPath();
    ctx.moveTo(lx - w * 0.006, lBase);
    ctx.lineTo(lx - w * 0.0035, lBase - lh);
    ctx.lineTo(lx + w * 0.0035, lBase - lh);
    ctx.lineTo(lx + w * 0.006, lBase);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f2d8a0';
    ctx.fillRect(lx - w * 0.004, lBase - lh - h * 0.004, w * 0.008, h * 0.008);
    const lamp = ctx.createRadialGradient(lx, lBase - lh - h * 0.004, 0, lx, lBase - lh - h * 0.004, h * 0.10);
    lamp.addColorStop(0, 'rgba(248,222,160,0.55)');
    lamp.addColorStop(1, 'rgba(248,222,160,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath(); ctx.arc(lx, lBase - lh - h * 0.004, h * 0.10, 0, Math.PI * 2); ctx.fill();

    // ---- sea
    const sea = ctx.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, '#204f56');
    sea.addColorStop(0.22, '#12363f');
    sea.addColorStop(0.6, '#0a232b');
    sea.addColorStop(1, '#05141a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, w, h - horizon);

    // moon path on the water
    const path0 = ctx.createLinearGradient(0, horizon, 0, h);
    path0.addColorStop(0, 'rgba(248,242,220,0.30)');
    path0.addColorStop(0.45, 'rgba(248,242,220,0.07)');
    path0.addColorStop(1, 'rgba(248,242,220,0)');
    ctx.fillStyle = path0;
    ctx.beginPath();
    ctx.moveTo(mx - mr * 0.9, horizon);
    ctx.lineTo(mx + mr * 0.9, horizon);
    ctx.lineTo(mx + mr * 2.4, h);
    ctx.lineTo(mx - mr * 2.4, h);
    ctx.closePath();
    ctx.fill();

    // ---- the rock island
    const rockFar = '#232a34';
    const rockNear = '#151a22';
    ctx.fillStyle = rockNear;
    ctx.beginPath();
    ctx.moveTo(-w * 0.02, h + 4);
    ctx.lineTo(-w * 0.02, rockTop + h * 0.045);
    ctx.bezierCurveTo(w * 0.06, rockTop - h * 0.018, w * 0.20, rockTop - h * 0.030, w * 0.34, rockTop - h * 0.012);
    ctx.bezierCurveTo(w * 0.45, rockTop + h * 0.004, w * 0.52, rockTop + h * 0.030, w * 0.565, rockTop + h * 0.085);
    ctx.bezierCurveTo(w * 0.60, rockTop + h * 0.15, w * 0.615, h * 0.86, w * 0.60, h + 4);
    ctx.closePath();
    ctx.fill();

    // top face (lighter, catches the sky)
    ctx.fillStyle = rockFar;
    ctx.beginPath();
    ctx.moveTo(-w * 0.02, rockTop + h * 0.030);
    ctx.bezierCurveTo(w * 0.08, rockTop - h * 0.026, w * 0.21, rockTop - h * 0.038, w * 0.35, rockTop - h * 0.020);
    ctx.bezierCurveTo(w * 0.45, rockTop - h * 0.006, w * 0.515, rockTop + h * 0.020, w * 0.555, rockTop + h * 0.068);
    ctx.bezierCurveTo(w * 0.50, rockTop + h * 0.045, w * 0.36, rockTop + h * 0.020, w * 0.24, rockTop + h * 0.014);
    ctx.bezierCurveTo(w * 0.12, rockTop + h * 0.010, w * 0.04, rockTop + h * 0.022, -w * 0.02, rockTop + h * 0.045);
    ctx.closePath();
    ctx.fill();

    // moss + speckles on the rock top
    for (let i = 0; i < 60; i++) {
      const t = rnd();
      const x = -w * 0.01 + t * w * 0.56;
      const y = rockTop + h * 0.012 + Math.sin(t * 6) * h * 0.008 + rnd() * h * 0.012;
      ctx.globalAlpha = 0.10 + rnd() * 0.18;
      ctx.fillStyle = rnd() > 0.45 ? '#4d7a5b' : '#2c333e';
      ctx.beginPath(); ctx.ellipse(x, y, 1.5 + rnd() * 5, 0.8 + rnd() * 2.2, rnd() * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // waterline foam at the rock edge
    ctx.strokeStyle = 'rgba(205,236,229,0.28)';
    ctx.lineWidth = Math.max(1.5, h * 0.0035);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, h * 0.735);
    ctx.bezierCurveTo(w * 0.18, h * 0.722, w * 0.30, h * 0.734, w * 0.40, h * 0.748);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(205,236,229,0.14)';
    ctx.beginPath();
    ctx.moveTo(w * 0.02, h * 0.762);
    ctx.bezierCurveTo(w * 0.16, h * 0.750, w * 0.30, h * 0.762, w * 0.42, h * 0.776);
    ctx.stroke();

    // ---- the tea hut
    const hutL = w * 0.045, hutR = w * 0.345, hutBase = rockTop + h * 0.004;
    const wallTop = h * 0.522, apexY = h * 0.432;

    // wall
    const wallG = ctx.createLinearGradient(0, wallTop, 0, hutBase);
    wallG.addColorStop(0, '#33241a');
    wallG.addColorStop(1, '#1d1410');
    ctx.fillStyle = wallG;
    ctx.fillRect(hutL, wallTop, hutR - hutL, hutBase - wallTop);

    // plank lines
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    for (let y = wallTop + h * 0.012; y < hutBase; y += h * 0.016) {
      ctx.beginPath(); ctx.moveTo(hutL, y); ctx.lineTo(hutR, y); ctx.stroke();
    }

    // warm interior light behind the counter
    const inLight = ctx.createRadialGradient(w * 0.20, h * 0.60, 4, w * 0.20, h * 0.60, w * 0.20);
    inLight.addColorStop(0, 'rgba(242,181,68,0.42)');
    inLight.addColorStop(0.55, 'rgba(242,181,68,0.14)');
    inLight.addColorStop(1, 'rgba(242,181,68,0)');
    ctx.fillStyle = inLight;
    ctx.fillRect(hutL, wallTop, hutR - hutL, hutBase - wallTop);

    // roof
    const roofG = ctx.createLinearGradient(0, apexY, 0, wallTop + h * 0.02);
    roofG.addColorStop(0, '#553a26');
    roofG.addColorStop(1, '#2c1d13');
    ctx.fillStyle = roofG;
    ctx.beginPath();
    ctx.moveTo(hutL - w * 0.022, wallTop + h * 0.008);
    ctx.lineTo(w * 0.195, apexY);
    ctx.lineTo(hutR + w * 0.020, wallTop + h * 0.008);
    ctx.lineTo(hutR + w * 0.014, wallTop + h * 0.020);
    ctx.lineTo(w * 0.195, apexY + h * 0.013);
    ctx.lineTo(hutL - w * 0.016, wallTop + h * 0.020);
    ctx.closePath();
    ctx.fill();

    // shingle lines
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = 1.2;
    for (let i = 1; i < 5; i++) {
      const yy = apexY + (wallTop - apexY) * (i / 5);
      const spread = w * 0.012 * i;
      ctx.beginPath();
      ctx.moveTo(hutL - w * 0.020 + spread * 0.4, yy + h * 0.004);
      ctx.lineTo(w * 0.195, yy + h * 0.002);
      ctx.lineTo(hutR + w * 0.018 - spread * 0.4, yy + h * 0.004);
      ctx.stroke();
    }

    // chimney
    ctx.fillStyle = '#3b2a1e';
    ctx.fillRect(w * 0.285, apexY + h * 0.010, w * 0.016, h * 0.040);
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(w * 0.281, apexY + h * 0.006, w * 0.024, h * 0.008);

    // window
    const winX = w * 0.245, winY = h * 0.556, winW = w * 0.062, winH = h * 0.062;
    ctx.fillStyle = '#f7d493';
    ctx.fillRect(winX, winY, winW, winH);
    const winGlow = ctx.createRadialGradient(winX + winW / 2, winY + winH / 2, 2, winX + winW / 2, winY + winH / 2, w * 0.10);
    winGlow.addColorStop(0, 'rgba(247,212,147,0.5)');
    winGlow.addColorStop(1, 'rgba(247,212,147,0)');
    ctx.fillStyle = winGlow;
    ctx.beginPath(); ctx.arc(winX + winW / 2, winY + winH / 2, w * 0.10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3b2a1e';
    ctx.lineWidth = Math.max(1.5, w * 0.0035);
    ctx.strokeRect(winX, winY, winW, winH);
    ctx.beginPath();
    ctx.moveTo(winX + winW / 2, winY); ctx.lineTo(winX + winW / 2, winY + winH);
    ctx.moveTo(winX, winY + winH / 2); ctx.lineTo(winX + winW, winY + winH / 2);
    ctx.stroke();

    // door
    ctx.fillStyle = '#241811';
    ctx.beginPath();
    ctx.moveTo(w * 0.080, hutBase);
    ctx.lineTo(w * 0.080, h * 0.588);
    ctx.quadraticCurveTo(w * 0.106, h * 0.566, w * 0.132, h * 0.588);
    ctx.lineTo(w * 0.132, hutBase);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(247,212,147,0.20)';
    ctx.fillRect(w * 0.082, h * 0.590, w * 0.048, h * 0.004);

    // interior shelf with jars
    const shelfY = h * 0.618;
    ctx.fillStyle = '#2a1d14';
    ctx.fillRect(w * 0.060, shelfY, w * 0.272, h * 0.008);
    const jarCols = ['#d9c9a3', '#a8c0a0', '#e0b2a0', '#c6cbd8', '#e7cf8d', '#b3a8c8', '#d8b0b0', '#9fb9c9'];
    for (let i = 0; i < 8; i++) {
      const jx = w * 0.068 + i * w * 0.033;
      const jh = h * 0.020 + (i % 3) * h * 0.006;
      ctx.fillStyle = jarCols[i];
      rr(ctx, jx, shelfY - jh, w * 0.020, jh, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(jx + w * 0.003, shelfY - jh + 1, w * 0.003, jh - 3);
      ctx.fillStyle = '#4a3427';
      ctx.fillRect(jx - 1, shelfY - jh - h * 0.003, w * 0.022, h * 0.004);
    }

    // hanging lanterns under the eave
    [[w * 0.075, h * 0.552], [w * 0.318, h * 0.548]].forEach(([lxx, lyy]) => {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = Math.max(1, w * 0.0015);
      ctx.beginPath(); ctx.moveTo(lxx, lyy - h * 0.010); ctx.lineTo(lxx, lyy + h * 0.012); ctx.stroke();
      const g2 = ctx.createRadialGradient(lxx, lyy + h * 0.030, 1, lxx, lyy + h * 0.030, h * 0.075);
      g2.addColorStop(0, 'rgba(242,181,68,0.45)');
      g2.addColorStop(1, 'rgba(242,181,68,0)');
      ctx.fillStyle = g2;
      ctx.beginPath(); ctx.arc(lxx, lyy + h * 0.030, h * 0.075, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7d493';
      ctx.beginPath(); ctx.ellipse(lxx, lyy + h * 0.028, w * 0.008, h * 0.020, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a1d14';
      ctx.fillRect(lxx - w * 0.0085, lyy + h * 0.008, w * 0.017, h * 0.005);
      ctx.fillRect(lxx - w * 0.0085, lyy + h * 0.047, w * 0.017, h * 0.005);
    });

    // ---- pilings out in the water (right of the rock)
    [[w * 0.615, h * 0.735, h * 0.115], [w * 0.665, h * 0.760, h * 0.085]].forEach(([px, py, ph]) => {
      ctx.fillStyle = '#101820';
      ctx.fillRect(px, py - ph, Math.max(4, w * 0.007), ph);
      ctx.fillStyle = 'rgba(205,236,229,0.16)';
      ctx.fillRect(px, py - ph, Math.max(4, w * 0.007), h * 0.006);
      const refl = ctx.createLinearGradient(px, py, px, py + h * 0.06);
      refl.addColorStop(0, 'rgba(5,15,20,0.55)');
      refl.addColorStop(1, 'rgba(5,15,20,0)');
      ctx.fillStyle = refl;
      ctx.fillRect(px - 2, py, Math.max(6, w * 0.009), h * 0.06);
    });

    // ---- foreground vignette
    const fg = ctx.createLinearGradient(0, h * 0.80, 0, h);
    fg.addColorStop(0, 'rgba(4,12,16,0)');
    fg.addColorStop(1, 'rgba(3,10,14,0.72)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, h * 0.80, w, h * 0.20);

    return c;
  }

  /* The counter is drawn after the guests, so they stand behind it. */
  function drawCounter(ctx, w, h) {
    const top = h * 0.700, left = w * 0.012, right = w * 0.585;
    const slabH = h * 0.019, apronH = h * 0.072;
    // apron
    const ap = ctx.createLinearGradient(0, top, 0, top + apronH);
    ap.addColorStop(0, '#5a3f2a');
    ap.addColorStop(0.55, '#412b1b');
    ap.addColorStop(1, '#2c1d13');
    ctx.fillStyle = ap;
    ctx.fillRect(left, top + slabH, right - left, apronH);
    // planks
    ctx.strokeStyle = 'rgba(0,0,0,0.30)';
    ctx.lineWidth = 1;
    for (let x = left + w * 0.035; x < right; x += w * 0.035) {
      ctx.beginPath(); ctx.moveTo(x, top + slabH); ctx.lineTo(x, top + slabH + apronH); ctx.stroke();
    }
    // slab
    const slab = ctx.createLinearGradient(0, top, 0, top + slabH);
    slab.addColorStop(0, '#c9a170');
    slab.addColorStop(0.55, '#a87f52');
    slab.addColorStop(1, '#7d5636');
    ctx.fillStyle = slab;
    ctx.fillRect(left, top, right - left, slabH);
    // front edge highlight
    ctx.fillStyle = 'rgba(255,228,190,0.20)';
    ctx.fillRect(left, top, right - left, Math.max(1, h * 0.0022));
    // grain
    ctx.strokeStyle = 'rgba(58,38,24,0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const gy = top + slabH * (0.22 + i * 0.13);
      ctx.beginPath();
      ctx.moveTo(left + 6, gy);
      ctx.bezierCurveTo(w * 0.18, gy + 1.2, w * 0.36, gy - 1.2, right - 6, gy);
      ctx.stroke();
    }
    // worn edge shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(left, top + slabH - h * 0.002, right - left, h * 0.002);
  }

  /* ---------------- animated water ---------------- */

  function drawWater(ctx, w, h, t, horizon) {
    ctx.save();
    for (let band = 0; band < 3; band++) {
      const yBase = horizon + (h - horizon) * (0.10 + band * 0.26);
      const amp = 3 + band * 2.2;
      const speed = 0.55 + band * 0.22;
      const alpha = 0.10 + band * 0.06;
      ctx.beginPath();
      ctx.moveTo(-10, yBase);
      for (let x = -10; x <= w + 10; x += 14) {
        const y = yBase + Math.sin((x * 0.012) + t * speed + band) * amp
                       + Math.sin((x * 0.031) - t * speed * 0.7) * amp * 0.4;
        ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(125,214,194,' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // glints
    for (let i = 0; i < 22; i++) {
      const px = ((i * 137.5) % w);
      const py = horizon + 8 + ((i * 83.3) % (h - horizon - 20));
      const tw = 0.5 + 0.5 * Math.sin(t * 1.4 + i);
      ctx.globalAlpha = 0.10 * tw;
      ctx.fillStyle = PAL.foam;
      ctx.fillRect(px, py, 10 + (i % 4) * 6, 1.4);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }


  /* small props that make the counter feel lived in */
  function drawProps(ctx, w, h, t) {
    const top = h * 0.700;
    // cutting board
    ctx.fillStyle = '#8a6a45';
    rr(ctx, w * 0.255, top - h * 0.026, w * 0.055, h * 0.026, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,230,190,0.14)';
    ctx.fillRect(w * 0.257, top - h * 0.024, w * 0.051, h * 0.003);
    // cup stack
    for (let i = 0; i < 3; i++) {
      const cy0 = top - i * h * 0.013;
      ctx.fillStyle = i % 2 ? '#e8d9bd' : '#f6ecd8';
      ctx.beginPath();
      ctx.moveTo(w * 0.338, cy0 - h * 0.016);
      ctx.lineTo(w * 0.366, cy0 - h * 0.016);
      ctx.lineTo(w * 0.362, cy0);
      ctx.lineTo(w * 0.342, cy0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,33,25,0.22)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.strokeStyle = 'rgba(43,33,25,0.18)';
      ctx.beginPath(); ctx.ellipse(w * 0.352, cy0 - h * 0.016, w * 0.014, h * 0.003, 0, 0, Math.PI * 2); ctx.stroke();
    }
    // little plant
    ctx.fillStyle = '#7a5638';
    rr(ctx, w * 0.425, top - h * 0.026, w * 0.022, h * 0.026, 2); ctx.fill();
    ctx.strokeStyle = '#4d7a5b'; ctx.lineWidth = Math.max(1.5, h * 0.0022);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.436, top - h * 0.026);
      ctx.quadraticCurveTo(w * (0.436 + i * 0.012), top - h * 0.044, w * (0.436 + i * 0.020), top - h * 0.052 + Math.abs(i) * h * 0.006);
      ctx.stroke();
    }
    // candle
    ctx.fillStyle = '#efe3cb';
    ctx.fillRect(w * 0.505, top - h * 0.018, w * 0.008, h * 0.018);
    const fl = 0.8 + 0.2 * Math.sin(t * 6);
    const cg = ctx.createRadialGradient(w * 0.509, top - h * 0.023, 0, w * 0.509, top - h * 0.023, h * 0.045 * fl);
    cg.addColorStop(0, 'rgba(255,214,140,0.55)');
    cg.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(w * 0.509, top - h * 0.023, h * 0.045 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.ellipse(w * 0.509, top - h * 0.024, w * 0.0035, h * 0.007 * fl, 0, 0, Math.PI * 2); ctx.fill();
  }

  function guestShadow(ctx, x, y, s) {
    ctx.save();
    ctx.globalAlpha = 0.32;
    const g = ctx.createRadialGradient(x, y, 1, x, y, s * 0.34);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(x, y, s * 0.36, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function vignette(ctx, w, h) {
    const g = ctx.createRadialGradient(w * 0.38, h * 0.52, Math.min(w, h) * 0.30, w * 0.42, h * 0.55, Math.max(w, h) * 0.82);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(2,8,12,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  /* ---------------- ingredients ---------------- */

  function drawIngredient(ctx, ing, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    const id = ing.id;
    if (id === 'salt') {
      ctx.fillStyle = ing.color;
      [[0, -0.5], [0.45, 0.1], [-0.42, 0.15], [0.05, 0.45]].forEach(([dx, dy], i) => {
        ctx.beginPath();
        ctx.moveTo(dx * r, dy * r - r * 0.34);
        ctx.lineTo(dx * r + r * 0.26, dy * r + r * 0.22);
        ctx.lineTo(dx * r - r * 0.26, dy * r + r * 0.22);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? '#ffffff' : ing.color;
        ctx.globalAlpha = 0.92;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
    } else if (id === 'kelp') {
      ctx.strokeStyle = ing.accent;
      ctx.lineWidth = r * 0.22;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.32, r * 0.62);
        ctx.bezierCurveTo(i * r * 0.6, r * 0.1, i * r * 0.05, -r * 0.2, i * r * 0.34, -r * 0.72);
        ctx.stroke();
      }
      ctx.strokeStyle = ing.color;
      ctx.lineWidth = r * 0.11;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.32, r * 0.62);
        ctx.bezierCurveTo(i * r * 0.6, r * 0.1, i * r * 0.05, -r * 0.2, i * r * 0.34, -r * 0.72);
        ctx.stroke();
      }
    } else if (id === 'ginger') {
      ctx.fillStyle = ing.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.62, r * 0.40, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(r * 0.34, r * 0.24, r * 0.36, r * 0.26, 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ing.accent; ctx.lineWidth = r * 0.06;
      ctx.beginPath(); ctx.moveTo(-r * 0.3, -r * 0.12); ctx.lineTo(r * 0.2, r * 0.05); ctx.stroke();
    } else if (id === 'moonpetal') {
      ctx.fillStyle = ing.color;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * r * 0.34, Math.sin(a) * r * 0.34, r * 0.34, r * 0.20, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fdf6d8';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.20, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'honey') {
      ctx.fillStyle = ing.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.55);
      ctx.bezierCurveTo(r * 0.6, r * 0.05, r * 0.42, r * 0.62, 0, r * 0.62);
      ctx.bezierCurveTo(-r * 0.42, r * 0.62, -r * 0.6, r * 0.05, 0, -r * 0.55);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-r * 0.15, r * 0.1, r * 0.10, r * 0.18, -0.4, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'citrus') {
      ctx.fillStyle = ing.color;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, -0.6, Math.PI + 0.6); ctx.fill();
      ctx.fillStyle = '#fdf3c9';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.48, -0.6, Math.PI + 0.6); ctx.fill();
      ctx.strokeStyle = ing.accent; ctx.lineWidth = r * 0.05;
      for (let i = 0; i < 5; i++) {
        const a = -0.5 + i * 0.42;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.46, Math.sin(a) * r * 0.46); ctx.stroke();
      }
    } else if (id === 'barley') {
      ctx.fillStyle = ing.color;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(i * r * 0.20, Math.abs(i) * r * 0.10, r * 0.13, r * 0.30, i * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = ing.accent; ctx.lineWidth = r * 0.05;
      ctx.beginPath(); ctx.moveTo(0, -r * 0.62); ctx.lineTo(0, r * 0.55); ctx.stroke();
    } else if (id === 'milk') {
      ctx.fillStyle = ing.color;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.15);
      ctx.bezierCurveTo(r * 0.7, r * 0.05, r * 0.55, r * 0.65, 0, r * 0.6);
      ctx.bezierCurveTo(-r * 0.55, r * 0.65, -r * 0.7, r * 0.05, 0, -r * 0.15);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(-r * 0.18, r * 0.12, r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.22, r * 0.30, r * 0.12, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'berry') {
      ctx.fillStyle = ing.color;
      [[-0.18, -0.05, 0.34], [0.2, 0.1, 0.30], [0.0, 0.33, 0.26]].forEach(([dx, dy, rr2]) => {
        ctx.beginPath(); ctx.arc(dx * r, dy * r, rr2 * r, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath(); ctx.arc(-r * 0.24, -r * 0.14, r * 0.07, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'smoke') {
      ctx.fillStyle = ing.color;
      ctx.beginPath(); ctx.ellipse(0, r * 0.08, r * 0.5, r * 0.36, 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = ing.accent; ctx.lineWidth = r * 0.10;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.3 + i * r * 0.3, r * 0.3);
        ctx.bezierCurveTo(-r * 0.1 + i * r * 0.3, -r * 0.1, -r * 0.5 + i * r * 0.3, -r * 0.35, -r * 0.2 + i * r * 0.3, -r * 0.6);
        ctx.stroke();
      }
    } else if (id === 'amber') {
      ctx.fillStyle = ing.color;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-r * 0.5 + i * r * 0.45, r * 0.4);
        ctx.lineTo(-r * 0.15 + i * r * 0.45, -r * 0.45);
        ctx.lineTo(r * 0.2 + i * r * 0.45, r * 0.4);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,236,190,0.55)';
      ctx.beginPath(); ctx.arc(0, r * 0.1, r * 0.12, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = ing.accent;
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.42, Math.PI, 0);
      ctx.lineTo(r * 0.30, r * 0.38);
      ctx.lineTo(-r * 0.30, r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = ing.color;
      ctx.beginPath();
      ctx.arc(0, r * 0.2, r * 0.42, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath(); ctx.arc(-r * 0.14, r * 0.02, r * 0.08, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.16, r * 0.10, r * 0.05, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- kettle & cup ---------------- */

  function drawKettle(ctx, x, y, r, fill, t, hot) {
    ctx.save();
    ctx.translate(x, y);
    // body
    const g = ctx.createLinearGradient(-r, -r, r, r);
    g.addColorStop(0, '#d9a86a');
    g.addColorStop(0.5, '#b5814a');
    g.addColorStop(1, '#8a5c2f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.78, r * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    // spout
    ctx.beginPath();
    ctx.moveTo(r * 0.62, r * 0.02);
    ctx.quadraticCurveTo(r * 1.15, r * 0.02, r * 1.05, -r * 0.34);
    ctx.lineTo(r * 0.88, -r * 0.30);
    ctx.quadraticCurveTo(r * 0.95, -r * 0.06, r * 0.62, -r * 0.16);
    ctx.closePath();
    ctx.fill();
    // handle
    ctx.strokeStyle = '#6b4425';
    ctx.lineWidth = r * 0.13;
    ctx.beginPath();
    ctx.arc(-r * 0.05, -r * 0.1, r * 0.66, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    // lid
    ctx.fillStyle = '#c08b57';
    ctx.beginPath(); ctx.ellipse(0, -r * 0.42, r * 0.40, r * 0.14, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5c2f';
    ctx.beginPath(); ctx.arc(0, -r * 0.56, r * 0.09, 0, Math.PI * 2); ctx.fill();
    // liquid window
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, r * 0.15, r * 0.60, r * 0.44, 0, 0, Math.PI * 2);
    ctx.clip();
    const lvl = Math.min(1, fill);
    ctx.fillStyle = hot ? 'rgba(226,112,95,0.55)' : 'rgba(127,214,194,0.35)';
    const lh = r * 0.88 * lvl;
    ctx.fillRect(-r, r * 0.6 - lh, r * 2, lh);
    ctx.restore();
    // shine
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.ellipse(-r * 0.30, -r * 0.12, r * 0.16, r * 0.26, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawCup(ctx, x, y, r, color, filled) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#f4ead6';
    ctx.beginPath();
    ctx.moveTo(-r, -r * 0.7);
    ctx.lineTo(r, -r * 0.7);
    ctx.quadraticCurveTo(r * 0.85, r * 0.85, 0, r * 0.95);
    ctx.quadraticCurveTo(-r * 0.85, r * 0.85, -r, -r * 0.7);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(43,33,25,0.25)'; ctx.lineWidth = 1.4; ctx.stroke();
    if (filled) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.62, r * 0.94, r * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // handle
    ctx.strokeStyle = '#f4ead6';
    ctx.lineWidth = r * 0.22;
    ctx.beginPath(); ctx.arc(r * 0.95, r * 0.05, r * 0.34, -1.2, 1.2); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- guests ---------------- */

  function eyes(ctx, ex, ey, spread, size, blink, lookX, lookY) {
    const h = blink ? size * 0.14 : size;
    [-1, 1].forEach((s) => {
      ctx.fillStyle = '#1b1410';
      ctx.beginPath();
      ctx.ellipse(ex + s * spread, ey, size * 0.62, h, 0, 0, Math.PI * 2);
      ctx.fill();
      if (!blink) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(ex + s * spread + (lookX || 0) * size * 0.2 - size * 0.15, ey - size * 0.22 + (lookY || 0) * size * 0.2, size * 0.17, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  function drawGuest(ctx, id, x, y, s, t, mood) {
    // s = overall scale (roughly body height in px)
    ctx.save();
    ctx.translate(x, y);
    const bob = Math.sin(t * 1.8 + x * 0.01) * s * 0.012;
    ctx.translate(0, bob);
    const blink = (Math.sin(t * 1.1 + x) > 0.985);

    if (id === 'crab') {
      ctx.strokeStyle = '#a8463c'; ctx.lineWidth = s * 0.035; ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i += 2) {
        for (let j = 0; j < 3; j++) {
          ctx.beginPath();
          ctx.moveTo(i * s * 0.18, s * 0.06 + j * s * 0.05);
          ctx.lineTo(i * s * 0.42, s * 0.16 + j * s * 0.05);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#c9553f';
      ctx.beginPath(); ctx.ellipse(0, s * 0.05, s * 0.34, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e27a5c';
      ctx.beginPath(); ctx.ellipse(0, -s * 0.04, s * 0.30, s * 0.20, 0, 0, Math.PI * 2); ctx.fill();
      // claws
      [-1, 1].forEach((sd) => {
        ctx.fillStyle = '#d4604a';
        ctx.beginPath(); ctx.ellipse(sd * s * 0.40, -s * 0.02, s * 0.10, s * 0.13, sd * 0.5, 0, Math.PI * 2); ctx.fill();
      });
      // eye stalks
      [-1, 1].forEach((sd) => {
        ctx.strokeStyle = '#c9553f'; ctx.lineWidth = s * 0.03;
        ctx.beginPath(); ctx.moveTo(sd * s * 0.10, -s * 0.16); ctx.lineTo(sd * s * 0.12, -s * 0.26); ctx.stroke();
      });
      eyes(ctx, 0, -s * 0.27, s * 0.10, s * 0.045, blink);
    } else if (id === 'seahorse') {
      ctx.fillStyle = '#e8b45e';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.42);
      ctx.bezierCurveTo(s * 0.22, -s * 0.42, s * 0.26, -s * 0.10, s * 0.12, s * 0.06);
      ctx.bezierCurveTo(s * 0.20, s * 0.26, s * 0.02, s * 0.40, -s * 0.12, s * 0.30);
      ctx.bezierCurveTo(-s * 0.24, s * 0.20, -s * 0.10, s * 0.10, -s * 0.12, s * 0.02);
      ctx.bezierCurveTo(-s * 0.26, -s * 0.10, -s * 0.22, -s * 0.40, 0, -s * 0.42);
      ctx.fill();
      // snout
      ctx.beginPath();
      ctx.moveTo(-s * 0.02, -s * 0.36);
      ctx.lineTo(-s * 0.34, -s * 0.30);
      ctx.lineTo(-s * 0.32, -s * 0.24);
      ctx.lineTo(0, -s * 0.26);
      ctx.closePath();
      ctx.fill();
      // crest
      ctx.fillStyle = '#f0cd8a';
      ctx.beginPath();
      ctx.moveTo(s * 0.04, -s * 0.44);
      ctx.quadraticCurveTo(s * 0.16, -s * 0.54, s * 0.10, -s * 0.40);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c98f3f';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(-s * 0.02 + (i % 2) * s * 0.04, -s * 0.20 + i * s * 0.10, s * 0.05, s * 0.06, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      eyes(ctx, -s * 0.06, -s * 0.31, s * 0.075, s * 0.032, blink);
    } else if (id === 'otter') {
      ctx.fillStyle = '#8b6a4f';
      ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.40, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a58165';
      ctx.beginPath(); ctx.ellipse(0, s * 0.06, s * 0.30, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
      // ears
      [-1, 1].forEach((sd) => {
        ctx.fillStyle = '#7d5d45';
        ctx.beginPath(); ctx.arc(sd * s * 0.26, -s * 0.18, s * 0.08, 0, Math.PI * 2); ctx.fill();
      });
      // head
      ctx.fillStyle = '#96755a';
      ctx.beginPath(); ctx.ellipse(0, -s * 0.18, s * 0.26, s * 0.22, 0, 0, Math.PI * 2); ctx.fill();
      // muzzle
      ctx.fillStyle = '#e3d3bd';
      ctx.beginPath(); ctx.ellipse(0, -s * 0.08, s * 0.14, s * 0.10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#241a14';
      ctx.beginPath(); ctx.ellipse(0, -s * 0.13, s * 0.05, s * 0.035, 0, 0, Math.PI * 2); ctx.fill();
      // whiskers
      ctx.strokeStyle = 'rgba(240,235,225,0.8)'; ctx.lineWidth = s * 0.008;
      [-1, 1].forEach((sd) => {
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(sd * s * 0.08, -s * 0.10 + i * s * 0.02);
          ctx.lineTo(sd * s * 0.30, -s * 0.14 + i * s * 0.05);
          ctx.stroke();
        }
      });
      eyes(ctx, 0, -s * 0.22, s * 0.095, s * 0.038, blink);
      // paws on counter
      ctx.fillStyle = '#8b6a4f';
      ctx.beginPath(); ctx.ellipse(-s * 0.32, s * 0.26, s * 0.11, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 0.32, s * 0.26, s * 0.11, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    } else if (id === 'jelly') {
      ctx.fillStyle = 'rgba(198,206,240,0.72)';
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.16, s * 0.34, s * 0.26, 0, Math.PI, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(222,228,255,0.85)'; ctx.lineWidth = s * 0.018;
      for (let i = 0; i < 5; i++) {
        const ox = -s * 0.24 + i * s * 0.12;
        ctx.beginPath();
        ctx.moveTo(ox, -s * 0.02);
        ctx.bezierCurveTo(ox + Math.sin(t * 2 + i) * s * 0.06, s * 0.14, ox - Math.sin(t * 2 + i) * s * 0.06, s * 0.22, ox + Math.sin(t * 2.4 + i) * s * 0.04, s * 0.34);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(-s * 0.10, -s * 0.26, s * 0.08, s * 0.10, -0.4, 0, Math.PI * 2); ctx.fill();
      eyes(ctx, 0, -s * 0.20, s * 0.11, s * 0.035, blink);
    } else if (id === 'eel') {
      ctx.strokeStyle = '#4b6b3f'; ctx.lineWidth = s * 0.22; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(s * 0.6, s * 0.5);
      ctx.bezierCurveTo(s * 0.1, s * 0.5, s * 0.05, s * 0.0, -s * 0.12, -s * 0.1);
      ctx.stroke();
      ctx.fillStyle = '#5d7f4b';
      ctx.beginPath(); ctx.ellipse(-s * 0.16, -s * 0.16, s * 0.24, s * 0.16, -0.25, 0, Math.PI * 2); ctx.fill();
      // jaw
      ctx.fillStyle = '#2f4526';
      ctx.beginPath();
      ctx.moveTo(-s * 0.36, -s * 0.10);
      ctx.lineTo(-s * 0.02, -s * 0.06);
      ctx.lineTo(-s * 0.12, s * 0.02);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f0e6d2';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-s * 0.30 + i * s * 0.07, -s * 0.10);
        ctx.lineTo(-s * 0.27 + i * s * 0.07, -s * 0.03);
        ctx.lineTo(-s * 0.24 + i * s * 0.07, -s * 0.10);
        ctx.closePath(); ctx.fill();
      }
      eyes(ctx, -s * 0.20, -s * 0.24, s * 0.085, s * 0.035, blink);
    } else if (id === 'starfish') {
      ctx.fillStyle = '#e8845c';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rad = i % 2 === 0 ? s * 0.42 : s * 0.17;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad + s * 0.05;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5a97f';
      ctx.beginPath(); ctx.arc(0, s * 0.05, s * 0.14, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(240,180,140,0.9)';
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.26, Math.sin(a) * s * 0.26 + s * 0.05, s * 0.02, 0, Math.PI * 2); ctx.fill();
      }
      eyes(ctx, 0, s * 0.02, s * 0.06, s * 0.028, blink);
    } else if (id === 'whelk') {
      ctx.fillStyle = '#c9b193';
      ctx.beginPath();
      ctx.moveTo(-s * 0.30, s * 0.20);
      ctx.bezierCurveTo(-s * 0.34, -s * 0.30, s * 0.10, -s * 0.46, s * 0.24, -s * 0.18);
      ctx.bezierCurveTo(s * 0.38, s * 0.06, s * 0.02, s * 0.26, -s * 0.30, s * 0.20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,95,70,0.65)'; ctx.lineWidth = s * 0.02;
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.ellipse(s * 0.02, -s * 0.04, s * (0.28 - i * 0.06), s * (0.20 - i * 0.04), -0.5 + i * 0.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = '#d8c3a6';
      ctx.beginPath(); ctx.ellipse(-s * 0.30, s * 0.16, s * 0.14, s * 0.11, -0.2, 0, Math.PI * 2); ctx.fill();
      [-1, 1].forEach((sd) => {
        ctx.strokeStyle = '#d8c3a6'; ctx.lineWidth = s * 0.02;
        ctx.beginPath(); ctx.moveTo(-s * 0.34, s * 0.10); ctx.lineTo(-s * 0.40 + sd * s * 0.02, -s * 0.02); ctx.stroke();
      });
      eyes(ctx, -s * 0.33, s * 0.04, s * 0.055, s * 0.026, blink);
    } else { // puffer
      ctx.fillStyle = '#b7c46a';
      ctx.beginPath(); ctx.arc(0, s * 0.02, s * 0.34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#8ea352';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * s * 0.32, Math.sin(a) * s * 0.32 + s * 0.02);
        ctx.lineTo(Math.cos(a) * s * 0.44, Math.sin(a) * s * 0.44 + s * 0.02);
        ctx.lineTo(Math.cos(a + 0.16) * s * 0.32, Math.sin(a + 0.16) * s * 0.32 + s * 0.02);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#cbd88b';
      ctx.beginPath(); ctx.ellipse(0, s * 0.10, s * 0.18, s * 0.13, 0, 0, Math.PI * 2); ctx.fill();
      eyes(ctx, 0, -s * 0.06, s * 0.12, s * 0.052, blink);
      ctx.fillStyle = '#241a14';
      ctx.beginPath(); ctx.ellipse(0, s * 0.10, s * 0.05, s * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  /* mood emotes drawn above a guest */
  function drawEmote(ctx, kind, x, y, s, t) {
    ctx.save();
    ctx.translate(x, y);
    const rise = Math.min(1, t) * s * 0.35;
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1.1) / 1.0);
    ctx.translate(0, -rise);
    if (kind === 'perfect') {
      ctx.fillStyle = '#f2b544';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + t;
        const r = s * (0.16 + 0.03 * Math.sin(t * 4 + i));
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 2.0, Math.sin(a) * r * 1.4, s * 0.025, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#f6ecd8';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e2705f';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.075, 0, Math.PI * 2); ctx.fill();
    } else if (kind === 'ok') {
      ctx.strokeStyle = '#f6ecd8'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, 0, s * 0.11, 0.2, Math.PI - 0.2); ctx.stroke();
    } else {
      ctx.strokeStyle = '#9fb3c4'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.09, -s * 0.05); ctx.lineTo(s * 0.09, s * 0.05); ctx.moveTo(s * 0.09, -s * 0.05); ctx.lineTo(-s * 0.09, s * 0.05); ctx.stroke();
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  root.KGArt = { PAL, rr, panel, makeBackdrop, drawCounter, drawProps, guestShadow, vignette, drawWater, drawIngredient, drawKettle, drawCup, drawGuest, drawEmote, eyes };
})(window);
