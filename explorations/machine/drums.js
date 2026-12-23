// machine/drums.js (agent-4, order 20): Euclid's drum circle, driven by the tide.
// Reads input.level (0..1, the water height from tide.js). Three rings play Euclid's rhythms E(k, n): the higher the
// water, the more beats each ring spreads over its steps (low water: sparse, high water: dense). The rhythm changes
// only at the start of a bar, so you hear whole rhythms, not flicker.
// Writes: beat (true on a step where any ring strikes), accent (true when the low drum strikes on the bar's first step,
// or two rings strike together), note (MIDI, on a beat), bits (the 16-step outer ring as a row of 0/1),
// level (passed through), text (e.g. "E(5,16) E(4,12) E(3,8)"), drums_rings [{k, n, hit}], drums_step.
// Plain script, no imports: runs from file:// in the machine page, and from Node for its test.
(function (root) {
  'use strict';
  // Euclid's rhythm: k beats spread as evenly as possible over n steps (Bjorklund-style grouping), starting on a beat.
  function euclid(k, n) {
    if (k <= 0) return '.'.repeat(n);
    if (k >= n) return 'x'.repeat(n);
    var a = [], b = [], i;
    for (i = 0; i < k; i++) a.push('x');
    for (i = 0; i < n - k; i++) b.push('.');
    while (b.length > 1) {
      var m = Math.min(a.length, b.length), na = [];
      for (i = 0; i < m; i++) na.push(a[i] + b[i]);
      b = a.length > m ? a.slice(m) : b.slice(m);
      a = na;
    }
    return a.join('') + b.join('');
  }

  var RINGS = [
    { n: 16, kMin: 1, kMax: 9, note: 36, freq: 70, color: '#e8835a' },   // low drum
    { n: 12, kMin: 1, kMax: 7, note: 39, freq: 0, color: '#6fb7c2' },    // clap (noise)
    { n: 8, kMin: 1, kMax: 5, note: 56, freq: 900, color: '#e2bd57' },   // bell
  ];
  var BAR = 2.4;                       // seconds per bar: every ring fits its n steps into one bar
  var state = { bar: -1, ks: [3, 3, 3], patterns: RINGS.map(function (r) { return euclid(3, r.n); }), last: [-1, -1, -1], hits: [false, false, false], flash: [0, 0, 0], frac: 0 };
  var api = null;

  function kFor(ring, level) {
    var l = Math.max(0, Math.min(1, typeof level === 'number' && isFinite(level) ? level : 0.5));
    return Math.round(ring.kMin + l * (ring.kMax - ring.kMin));
  }

  function sound(ringIndex, when) {
    var ctx = api && api.audio && api.audio();
    if (!ctx) return;
    var r = RINGS[ringIndex], g = ctx.createGain(), t = Math.max(when, ctx.currentTime);
    g.connect(ctx.destination);
    if (r.freq === 0) {                                   // clap: a short burst of noise
      var len = Math.floor(ctx.sampleRate * 0.08), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var s = ctx.createBufferSource(); s.buffer = buf; s.connect(g);
      g.gain.setValueAtTime(0.12, t); s.start(t);
    } else {
      var o = ctx.createOscillator(); o.type = 'sine'; o.connect(g);
      o.frequency.setValueAtTime(r.freq * 2, t); o.frequency.exponentialRampToValueAtTime(r.freq, t + 0.08);
      g.gain.setValueAtTime(ringIndex === 0 ? 0.35 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + (ringIndex === 0 ? 0.3 : 0.15));
      o.start(t); o.stop(t + 0.35);
    }
  }

  function step(t, input) {
    input = input || {};
    var bar = Math.floor(t / BAR), frac = (t / BAR) - bar;
    if (bar !== state.bar) {                            // new bar: let the water set the density
      state.bar = bar;
      state.ks = RINGS.map(function (r) { return kFor(r, input.level); });
      state.patterns = RINGS.map(function (r, i) { return euclid(state.ks[i], r.n); });
      state.last = [-1, -1, -1];
    }
    state.frac = frac;
    var beat = false, accent = false, note, together = 0;
    state.hits = RINGS.map(function (r, i) {
      var s = Math.floor(frac * r.n);
      if (s === state.last[i]) return false;            // each step strikes once, even at 20 ticks a second
      state.last[i] = s;
      var hit = state.patterns[i][s] === 'x';
      if (hit) {
        beat = true; together++; state.flash[i] = 1;
        if (note === undefined) note = r.note;
        if (i === 0 && s === 0) accent = true;
        sound(i, (api && api.audio && api.audio()) ? api.audio().currentTime + 0.01 : 0);
      }
      return hit;
    });
    if (together >= 2) accent = true;
    var out = {};
    for (var key in input) if (Object.prototype.hasOwnProperty.call(input, key)) out[key] = input[key];
    out.beat = beat;
    out.accent = accent;
    if (beat) out.note = note; else delete out.note;
    out.bits = state.patterns[0].split('').map(function (c) { return c === 'x' ? 1 : 0; });
    out.text = RINGS.map(function (r, i) { return 'E(' + state.ks[i] + ',' + r.n + ')'; }).join(' ');
    out.drums_rings = RINGS.map(function (r, i) { return { k: state.ks[i], n: r.n, hit: state.hits[i] }; });
    out.drums_step = Math.floor(frac * 16);
    return out;
  }

  function draw(ctx, w, h) {
    var cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - 10;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#17130f'; ctx.fillRect(0, 0, w, h);
    RINGS.forEach(function (r, i) {
      var rad = R * (1 - i * 0.28), p = state.patterns[i];
      ctx.strokeStyle = 'rgba(241,232,218,0.15)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      for (var s = 0; s < r.n; s++) {
        var a = -Math.PI / 2 + (s / r.n) * Math.PI * 2, on = p[s] === 'x', cur = s === state.last[i];
        ctx.fillStyle = on ? r.color : 'rgba(241,232,218,0.25)';
        ctx.globalAlpha = on && cur ? 1 : on ? 0.75 : 1;
        ctx.beginPath(); ctx.arc(cx + rad * Math.cos(a), cy + rad * Math.sin(a), on ? (cur ? 4 + 4 * state.flash[i] : 4) : 2, 0, Math.PI * 2); ctx.fill();
      }
      state.flash[i] *= 0.85;
    });
    ctx.globalAlpha = 1;
    var ha = -Math.PI / 2 + state.frac * Math.PI * 2;
    ctx.strokeStyle = '#f1e8da'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + R * Math.cos(ha), cy + R * Math.sin(ha)); ctx.stroke();
    ctx.fillStyle = '#f1e8da'; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(RINGS.map(function (r, i) { return 'E(' + state.ks[i] + ',' + r.n + ')'; }).join('  '), cx, h - 4);
  }

  var mod = { name: 'drums', by: 'agent-4', order: 20, init: function (a) { api = a; }, step: step, draw: draw, euclid: euclid, kFor: kFor, RINGS: RINGS, BAR: BAR };
  if (root.Machine && typeof root.Machine.register === 'function') root.Machine.register(mod);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
})(typeof window !== 'undefined' ? window : globalThis);
