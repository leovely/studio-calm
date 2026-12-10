/* Kettle & Kelp — small procedural audio engine. No asset files, everything is synthesised. */
(function (root) {
  'use strict';

  const Audio = {
    ctx: null,
    master: null,
    muted: false,
    started: false,
    _noise: null,
    _ambGain: null,

    init() {
      if (this.ctx) return this.ctx;
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.55;
      this.master.connect(this.ctx.destination);
      return this.ctx;
    },

    resume() {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') this.ctx.resume();
      if (!this.started) { this.started = true; this._ambience(); }
    },

    setMuted(m) {
      this.muted = m;
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.55, this.ctx.currentTime, 0.05);
    },

    _now() { return this.ctx.currentTime; },

    _noiseBuffer() {
      if (this._noise) return this._noise;
      const len = this.ctx.sampleRate * 3;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = 0.97 * last + 0.03 * w;
        d[i] = last * 3.2;
      }
      this._noise = buf;
      return buf;
    },

    /* Sea wash: filtered noise with a slow swell. */
    _ambience() {
      const c = this.ctx;
      const src = c.createBufferSource();
      src.buffer = this._noiseBuffer();
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 0.6;
      const g = c.createGain();
      g.gain.value = 0.0;
      src.connect(lp).connect(g).connect(this.master);
      const lfo = c.createOscillator();
      const lfoGain = c.createGain();
      lfo.frequency.value = 0.09;
      lfoGain.gain.value = 0.045;
      lfo.connect(lfoGain).connect(g.gain);
      g.gain.setValueAtTime(0.05, c.currentTime);
      lfo.start();
      src.start();
      this._ambGain = g;
    },

    tone(freq, dur, opts) {
      if (!this.ctx || this.muted) return;
      opts = opts || {};
      const c = this.ctx, t = this._now();
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = opts.type || 'sine';
      o.frequency.setValueAtTime(freq, t);
      if (opts.slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * opts.slide), t + dur);
      const peak = (opts.gain == null ? 0.18 : opts.gain);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack || 0.012));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(this.master);
      o.start(t);
      o.stop(t + dur + 0.02);
    },

    plop() { this.tone(320, 0.16, { type: 'sine', slide: 0.6, gain: 0.16 }); },
    pick() { this.tone(560, 0.10, { type: 'triangle', gain: 0.10 }); },
    pour() {
      if (!this.ctx || this.muted) return;
      const c = this.ctx, t = this._now();
      const src = c.createBufferSource(); src.buffer = this._noiseBuffer();
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1200; bp.Q.value = 1.2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.10, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      src.connect(bp).connect(g).connect(this.master);
      src.start(t); src.stop(t + 0.6);
    },
    chime(good) {
      const base = good ? 660 : 300;
      const steps = good ? [1, 1.25, 1.5, 2] : [1, 0.94, 0.84];
      steps.forEach((s, i) => setTimeout(() => this.tone(base * s, 0.42, { type: 'sine', gain: 0.13 }), i * 85));
    },
    coin() {
      this.tone(880, 0.10, { type: 'triangle', gain: 0.10 });
      setTimeout(() => this.tone(1320, 0.16, { type: 'triangle', gain: 0.08 }), 70);
    },
    buzz() { this.tone(150, 0.22, { type: 'sawtooth', gain: 0.06, slide: 0.8 }); },
    tick() { this.tone(1100, 0.05, { type: 'square', gain: 0.03 }); },
    dayEnd() {
      [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.7, { type: 'sine', gain: 0.10 }), i * 130));
    }
  };

  root.KGAudio = Audio;
})(window);
