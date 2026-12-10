/* Skyline Draft Blitz — Web Audio sound engine.
 * Every sound is synthesised at runtime: no audio files, no licences, nothing
 * to load on a flaky booth network. The context is created on the first tap
 * (browser autoplay rules) and stays muted until then. */
window.DraftBlitz = window.DraftBlitz || {};
(function (DB) {
  'use strict';

  var ctx = null;
  var master = null;
  var muted = false;
  var MUTE_KEY = 'skyline.draftblitz.muted';

  try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') { ctx.resume().catch(function () {}); }
  }

  /* A single shaped tone. */
  function tone(opts) {
    if (!ctx || muted) return;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var dur = opts.dur || 0.14;
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = opts.type || 'triangle';
    osc.frequency.setValueAtTime(opts.freq, t0);
    if (opts.to) osc.frequency.exponentialRampToValueAtTime(Math.max(40, opts.to), t0 + dur);

    var peak = (opts.gain == null ? 0.22 : opts.gain);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /* Short filtered noise burst, used for misses. */
  function noise(opts) {
    if (!ctx || muted) return;
    var dur = opts.dur || 0.18;
    var t0 = ctx.currentTime + (opts.delay || 0);
    var frames = Math.max(1, Math.floor(ctx.sampleRate * dur));
    var buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < frames; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / frames, 2.2);
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = opts.freq || 420;
    filter.Q.value = 0.9;
    var gain = ctx.createGain();
    gain.gain.value = opts.gain == null ? 0.35 : opts.gain;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t0);
  }

  var API = {
    unlock: function () {
      ensure();
      resume();
    },
    isMuted: function () { return muted; },
    setMuted: function (v) {
      muted = !!v;
      try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) {}
    },
    toggle: function () { API.setMuted(!muted); return muted; },

    play: function (name, extra) {
      if (!ctx || muted) return;
      resume();
      switch (name) {
        case 'start':
          tone({ freq: 330, to: 660, dur: 0.22, type: 'triangle', gain: 0.2 });
         tone({ freq: 660, to: 990, dur: 0.18, type: 'sine', gain: 0.14, delay: 0.1 });
          break;

        case 'pick':
          tone({ freq: 720, to: 1080, dur: 0.1, type: 'triangle', gain: 0.18 });
          break;

        case 'streak':
          /* Rising pitch per streak step, so a good run sounds like it. */
          var step = Math.min(extra || 0, 12);
          var f = 620 * Math.pow(1.0595, step);
          tone({ freq: f, to: f * 1.5, dur: 0.12, type: 'triangle', gain: 0.2 });
          tone({ freq: f * 1.5, dur: 0.09, type: 'sine', gain: 0.1, delay: 0.06 });
          break;

        case 'miss':
          tone({ freq: 220, to: 90, dur: 0.22, type: 'sawtooth', gain: 0.16 });
          noise({ freq: 320, dur: 0.16, gain: 0.22 });
          break;

        case 'roster':
          [523, 659, 784, 1046].forEach(function (fq, i) {
            tone({ freq: fq, dur: 0.16, type: 'triangle', gain: 0.16, delay: i * 0.06 });
          });
          break;

        case 'tick':
          tone({ freq: 1200, dur: 0.05, type: 'square', gain: 0.08 });
          break;

        case 'end':
          [392, 523, 659, 784, 1046].forEach(function (fq, i) {
            tone({ freq: fq, dur: 0.5, type: 'triangle', gain: 0.15, delay: i * 0.09 });
          });
          break;

        case 'ui':
          tone({ freq: 520, dur: 0.06, type: 'sine', gain: 0.1 });
          break;
      }
    }
  };

  DB.audio = API;
})(window.DraftBlitz);
