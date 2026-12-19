/* Procedural Web Audio sound effects for the typing shooter. */
(function (root) {
  'use strict';

  var STORAGE_KEY = 'shooter.muted';
  var MASTER_GAIN = 0.3;
  var MAX_VOICES = 24;
  var hasOwn = Object.prototype.hasOwnProperty;

  var ctx = null, master = null, noise = null;
  var voices = 0, resuming = false, muted = false;
  var lastPlayed = {};

  // localStorage can throw (file://, privacy modes), so every access is guarded.
  function storage() {
    try { return root.localStorage || localStorage; } catch (e) { return null; }
  }
  try { var saved = storage(); muted = !!saved && saved.getItem(STORAGE_KEY) === '1'; } catch (e) {}

  function getContext() {
    if (ctx && ctx.state === 'closed') { ctx = master = noise = null; voices = 0; resuming = false; }
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (typeof AC !== 'function') return null;
    try {
      var c = new AC();
      var m = c.createGain();
      m.gain.value = muted ? 0 : MASTER_GAIN;
      m.connect(c.destination);
      ctx = c; master = m; noise = null; voices = 0;
      return c;
    } catch (e) {
      return null;
    }
  }

  // Attack/decay envelope; exponential ramps never touch zero.
  function envelope(param, t, peak, attack, dur) {
    param.setValueAtTime(0.0001, t);
    param.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.min(attack, dur / 2));
    param.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  // Release a source's nodes when it ends, and keep a hard cap on live voices.
  function keep(source, chain) {
    voices++;
    source.onended = function () {
      voices = Math.max(0, voices - 1);
      try { source.disconnect(); } catch (e) {}
      for (var i = 0; i < chain.length; i++) {
        try { chain[i].disconnect(); } catch (e) {}
      }
    };
  }

  // tone(c, t, { type, from, to, dur, gain, attack, lp })
  function tone(c, t, o) {
    if (voices >= MAX_VOICES) return;
    var osc = c.createOscillator();
    var gain = c.createGain();
    var chain = [gain];
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.from, t);
    if (o.to && o.to !== o.from) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    envelope(gain.gain, t, o.gain, o.attack == null ? 0.004 : o.attack, o.dur);
    var out = gain;
    if (o.lp) {
      var filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = o.lp;
      gain.connect(filter);
      chain.push(filter);
      out = filter;
    }
    osc.connect(gain);
    out.connect(master);
    osc.start(t);
    osc.stop(t + o.dur + 0.02);
    keep(osc, chain);
  }

  // One second of white noise is generated once per AudioContext and reused.
  function noiseBuffer(c) {
    if (noise) return noise;
    var length = Math.floor(c.sampleRate);
    var buffer = c.createBuffer(1, length, c.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    noise = buffer;
    return buffer;
  }

  // hiss(c, t, { type, from, to, dur, gain, attack, q })
  function hiss(c, t, o) {
    if (voices >= MAX_VOICES) return;
    var src = c.createBufferSource();
    var filter = c.createBiquadFilter();
    var gain = c.createGain();
    src.buffer = noiseBuffer(c);
    filter.type = o.type || 'bandpass';
    filter.Q.value = o.q == null ? 0.9 : o.q;
    filter.frequency.setValueAtTime(o.from, t);
    if (o.to && o.to !== o.from) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
    envelope(gain.gain, t, o.gain, o.attack == null ? 0.004 : o.attack, o.dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t);
    src.stop(t + o.dur + 0.03);
    keep(src, [filter, gain]);
  }

  var SFX = {
    click: function (c, t) {
      tone(c, t, { type: 'triangle', from: 820, to: 560, dur: 0.055, gain: 0.26, attack: 0.002, lp: 2200 });
    },
    countdown: function (c, t) {
      tone(c, t, { type: 'square', from: 523.25, dur: 0.095, gain: 0.12, attack: 0.003, lp: 1500 });
      tone(c, t, { type: 'sine', from: 1046.5, dur: 0.08, gain: 0.09, attack: 0.002 });
    },
    go: function (c, t) {
      tone(c, t, { type: 'triangle', from: 523.25, to: 1046.5, dur: 0.24, gain: 0.22, attack: 0.004, lp: 3600 });
      tone(c, t + 0.01, { type: 'sine', from: 1046.5, to: 2093, dur: 0.22, gain: 0.08, attack: 0.004 });
    },
    shoot: function (c, t) {
      tone(c, t, { type: 'triangle', from: 1320, to: 420, dur: 0.07, gain: 0.085, attack: 0.002, lp: 2800 });
    },
    wrong: function (c, t) {
      tone(c, t, { type: 'sawtooth', from: 150, to: 92, dur: 0.16, gain: 0.18, attack: 0.004, lp: 480 });
    },
    word: function (c, t) {
      tone(c, t, { type: 'sine', from: 240, to: 62, dur: 0.17, gain: 0.36, attack: 0.002 });
      hiss(c, t, { type: 'lowpass', from: 2200, to: 350, dur: 0.19, gain: 0.26, q: 0.8, attack: 0.002 });
    },
    bonus: function (c, t) {
      tone(c, t, { type: 'sine', from: 280, to: 70, dur: 0.16, gain: 0.3, attack: 0.002 });
      hiss(c, t, { type: 'highpass', from: 2500, to: 5200, dur: 0.26, gain: 0.14, q: 0.7, attack: 0.012 });
      var notes = [1046.5, 1318.5, 1568, 2093];
      for (var i = 0; i < notes.length; i++) {
        tone(c, t + 0.03 + i * 0.045, { type: 'triangle', from: notes[i], dur: 0.14, gain: 0.11 - i * 0.015, attack: 0.003, lp: 6000 });
      }
    },
    blast: function (c, t) {
      hiss(c, t, { from: 260, to: 1900, dur: 0.28, gain: 0.3, q: 1.2, attack: 0.07 });
      hiss(c, t + 0.16, { from: 2200, to: 260, dur: 0.46, gain: 0.26, q: 0.8, attack: 0.015 });
      tone(c, t + 0.15, { type: 'sine', from: 170, to: 44, dur: 0.55, gain: 0.58, attack: 0.012 });
      tone(c, t + 0.15, { type: 'triangle', from: 110, to: 55, dur: 0.36, gain: 0.2, attack: 0.01, lp: 520 });
      hiss(c, t + 0.15, { type: 'lowpass', from: 1500, to: 120, dur: 0.52, gain: 0.4, q: 0.7, attack: 0.012 });
    },
    levelup: function (c, t) {
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        tone(c, t + i * 0.07, { type: 'triangle', from: notes[i], dur: 0.13, gain: 0.24, attack: 0.004, lp: 3200 });
      }
    },
    gameover: function (c, t) {
      tone(c, t, { type: 'triangle', from: 415, to: 196, dur: 0.58, gain: 0.36, attack: 0.03, lp: 1000 });
      tone(c, t + 0.06, { type: 'sawtooth', from: 277, to: 115, dur: 0.5, gain: 0.1, attack: 0.05, lp: 520 });
    },
    record: function (c, t) {
      var notes = [783.99, 1046.5, 1318.5, 1568];
      for (var i = 0; i < notes.length; i++) {
        var hold = i === notes.length - 1 ? 0.19 : 0.13;
        tone(c, t + i * 0.05, { type: 'triangle', from: notes[i], dur: hold, gain: 0.23, attack: 0.003, lp: 5200 });
      }
      tone(c, t + 0.15, { type: 'sine', from: 3136, dur: 0.19, gain: 0.06, attack: 0.003 });
    }
  };

  // Minimum milliseconds between triggers of the same effect.
  var GAPS = {
    click: 35, countdown: 55, go: 90, shoot: 22, wrong: 75, word: 55,
    bonus: 90, blast: 140, levelup: 100, gameover: 160, record: 110
  };

  function launch(fx, c) {
    try { fx(c, c.currentTime + 0.005); } catch (e) {}
  }

  function play(name) {
    if (muted || typeof name !== 'string' || !hasOwn.call(SFX, name)) return;
    try {
      var now = Date.now();
      if (lastPlayed[name] && now - lastPlayed[name] < GAPS[name]) return;
      lastPlayed[name] = now;
      var c = getContext();
      if (!c) return;
      if (c.state && c.state !== 'running') {
        if (c.state === 'closed' || resuming) return;
        resuming = true;
        var pending = c.resume && c.resume();
        if (!pending || typeof pending.then !== 'function') { resuming = false; return; }
        var fx = SFX[name];
        pending.then(function () {
          resuming = false;
          if (!muted && c.state === 'running') launch(fx, c);
        }, function () { resuming = false; });
        return;
      }
      launch(SFX[name], c);
    } catch (e) { resuming = false; }
  }

  function setMuted(value) {
    muted = !!value;
    try { var s = storage(); if (s) s.setItem(STORAGE_KEY, muted ? '1' : '0'); } catch (e) {}
    if (master) {
      try { master.gain.setTargetAtTime(muted ? 0 : MASTER_GAIN, ctx.currentTime, 0.015); } catch (e) {}
    }
  }

  root.ShooterAudio = {
    play: play,
    setMuted: setMuted,
    isMuted: function () { return muted; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
