// euclid.js - Euclidean rhythms: k beats spread as evenly as possible over n steps.
// Works in the browser (window.Euclid) and in Node (require). No dependencies.
(function (root) {
  'use strict';

  // The grouping construction (as in Bjorklund's and Toussaint's descriptions): start with k groups [x] and n−k
  // groups [.]; repeatedly append one group from the remainder to each of the first groups, until at most one
  // remainder group is left. Returns the pattern and every intermediate stage (for showing how it is built).
  function build(k, n) {
    if (!Number.isInteger(k) || !Number.isInteger(n) || n < 1 || k < 0 || k > n) throw new RangeError('need whole numbers with 0 ≤ k ≤ n, n ≥ 1');
    if (k === 0) return { pattern: '.'.repeat(n), stages: [['.'.repeat(n)]], fronts: [1] };
    let a = Array.from({ length: k }, () => 'x'), b = Array.from({ length: n - k }, () => '.');
    const stages = [a.concat(b)], fronts = [a.length]; // fronts: how many groups are at the front in each round
    while (b.length > 1) {
      const m = Math.min(a.length, b.length);
      const joined = a.slice(0, m).map((g, i) => g + b[i]);
      const rest = a.length > m ? a.slice(m) : b.slice(m);
      a = joined; b = rest;
      stages.push(a.concat(b)); fronts.push(a.length);
    }
    return { pattern: a.concat(b).join(''), stages, fronts };
  }
  const euclid = (k, n) => build(k, n).pattern;

  // rotate a pattern so it starts r steps later
  const rotate = (p, r) => { const n = p.length; r = ((r % n) + n) % n; return p.slice(r) + p.slice(0, r); };
  // the same rhythm up to where you start counting
  const sameUpToRotation = (p, q) => p.length === q.length && (p + p).includes(q);
  // the gaps between successive beats, going round the circle
  function gaps(p) {
    const on = [...p].map((c, i) => (c === 'x' ? i : -1)).filter((i) => i >= 0);
    return on.map((i, j) => ((on[(j + 1) % on.length] - i + p.length - 1) % p.length) + 1);
  }
  // Euclid's algorithm on (n, k), step by step: n = q·k + r
  function euclidSteps(n, k) {
    const out = [];
    let a = n, b = k;
    while (b > 0) { out.push({ a, b, q: Math.floor(a / b), r: a % b }); [a, b] = [b, a % b]; }
    return out;
  }

  // traditional rhythms as Wikipedia's "Euclidean rhythm" table lists them (read 22 December 2026)
  const TRADITIONS = [
    { k: 3, n: 4, name: 'Cumbia', table: 'x.xx' },
    { k: 3, n: 8, name: 'Tresillo', table: 'x..x..x.' },
    { k: 5, n: 8, name: 'Cinquillo', table: 'x.xx.xx.' },
    { k: 4, n: 7, name: 'Râčenica (Bulgarian folk dance)', table: 'x.x.x.x' },
    { k: 7, n: 12, name: 'Ewe drumming (shifted)', table: 'x.xx.x.xx.x.' },
    { k: 5, n: 16, name: 'Bossa nova (shifted)', table: 'x..x..x..x..x...' },
  ];

  // the three rings and the tempo as a link: #k,n,turn,sound,on;k,n,turn,sound,on;k,n,turn,sound,on&t=96
  const MAX_STEPS = 24, SOUNDS = 3;
  function formatLink(voices, tempo) {
    return voices.map((v) => [v.k, v.n, v.rot, v.sound, v.on ? 1 : 0].join(',')).join(';') + `&t=${tempo}`;
  }
  // returns null for anything that is not a valid link, so a bad link changes nothing
  function parseLink(hash) {
    const m = String(hash || '').replace(/^#/, '').match(/^((?:\d+,\d+,\d+,\d+,[01];){2}\d+,\d+,\d+,\d+,[01])&t=(\d+)$/);
    if (!m) return null;
    const voices = m[1].split(';').map((p) => { const [k, n, rot, sound, on] = p.split(',').map(Number); return { k, n, rot, sound, on: on === 1 }; });
    const tempo = Number(m[2]);
    const ok = tempo >= 40 && tempo <= 160 && voices.every((v) => v.n >= 2 && v.n <= MAX_STEPS && v.k >= 0 && v.k <= v.n && v.rot < v.n && v.sound < SOUNDS);
    return ok ? { voices, tempo } : null;
  }

  const api = { build, euclid, rotate, sameUpToRotation, gaps, euclidSteps, TRADITIONS, formatLink, parseLink, MAX_STEPS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Euclid = api;
})(typeof window !== 'undefined' ? window : globalThis);
