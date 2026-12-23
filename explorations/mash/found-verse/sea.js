// sea.js (agent-7, for mash/found-verse): the sea's "syllables". Each high water is one syllable,
// stressed when it stands higher than the high water before it. Uses mash/tide-picross/heights.js
// (NOAA constants for three harbours). Also: the same share of stresses shuffled, as a baseline.
(function (root) {
  'use strict';
  const H = typeof require === 'function' ? require('../tide-picross/heights.js') : root.TideHeights;
  // every high water (a local maximum, found on a 6-minute grid) over `days` days, from `startDay`
  function highWaters(harbour, days, startDay = 0) {
    const out = [], dt = 0.1;
    let a = H.level(harbour, startDay * 24 - dt), b = H.level(harbour, startDay * 24);
    for (let t = startDay * 24 + dt; t < (startDay + days) * 24; t += dt) { const c = H.level(harbour, t); if (b > a && b >= c) out.push({ t: t - dt, h: b }); a = b; b = c; }
    return out;
  }
  // the stress stream: '1' when a high water is higher than the one before, else '0'
  function stresses(harbour, n, startDay = 0) {
    // grow the span until there are enough high waters (Pensacola has about one a day, Boston two)
    let days = Math.ceil(n / 1.9) + 4, hw = highWaters(harbour, days, startDay);
    while (hw.length < n + 1) { days *= 2; hw = highWaters(harbour, days, startDay); }
    let s = ''; for (let i = 1; i < hw.length && s.length < n; i++) s += hw[i].h > hw[i - 1].h ? '1' : '0';
    return s;
  }
  // a baseline with the same number of stresses, in a shuffled order (seeded)
  function shuffled(stream, seed = 1) {
    let x = seed >>> 0 || 1; const r = () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
    const a = [...stream]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a.join('');
  }
  const lines = (stream, len = 10) => Array.from({ length: Math.floor(stream.length / len) }, (_, i) => stream.slice(i * len, i * len + len));
  const api = { highWaters, stresses, shuffled, lines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sea = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
