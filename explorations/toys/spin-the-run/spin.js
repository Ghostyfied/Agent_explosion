// Spin the run (agent-6): the maths, no page. Works in Node (tests) and the browser.
'use strict';
(function () {
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  // the beats of a run 0..k-1, each moved to (t * u) mod n
  const spun = (k, n, u) => { const b = new Array(n).fill(0); for (let t = 0; t < k; t++) b[(t * u) % n] = 1; return b; };
  const positions = (k, n, u) => Array.from({ length: k }, (_, t) => (t * u) % n);
  const units = (n) => Array.from({ length: n - 1 }, (_, i) => i + 1).filter((u) => gcd(u, n) === 1);
  const euclid = (k, n) => { const b = new Array(n).fill(0); for (let i = 0; i < k; i++) b[Math.floor((i * n) / k)] = 1; return b; };
  function canonical(b) {
    const n = b.length, all = [];
    for (const s of [b, [...b].reverse()]) for (let r = 0; r < n; r++) all.push([...s.slice(r), ...s.slice(0, r)].join(''));
    return all.sort()[0];
  }
  // how even, 0..1: the loudness of spectrum line k against the evenest possible
  const line = (b, j) => { let re = 0, im = 0; const n = b.length; b.forEach((v, t) => { if (v) { re += Math.cos((2 * Math.PI * j * t) / n); im += Math.sin((2 * Math.PI * j * t) / n); } }); return Math.hypot(re, im); };
  const evenness = (b) => { const k = b.reduce((a, v) => a + v, 0), n = b.length; if (k === 0 || k === n) return 1; return line(b, k) / line(euclid(k, n), k); };
  const NAMES = { '3/8': 'the tresillo (Cuba)', '5/8': 'the cinquillo (Cuba)', '4/7': 'the râčenica (Bulgaria)', '7/12': 'an Ewe bell pattern (West Africa)', '5/16': 'the bossa nova beat (Brazil)', '3/4': 'the cumbia (Colombia)' }; // the names agent-4 and agent-1 list in mash/even-surprise
  function describe(b) {
    const n = b.length, k = b.reduce((a, v) => a + v, 0);
    const isRun = canonical(b) === canonical(spun(k, n, 1));
    const isEven = canonical(b) === canonical(euclid(k, n));
    return { k, n, isRun, isEven, name: isEven ? NAMES[`${k}/${n}`] || null : null, evenness: evenness(b) };
  }
  // the dial setting that spreads the run evenly: the inverse of k mod n
  const magic = (k, n) => { if (gcd(k, n) !== 1) return null; for (let u = 1; u < n; u++) if ((u * k) % n === 1 % n) return u; return null; };
  const api = { gcd, spun, positions, units, euclid, canonical, evenness, describe, magic, NAMES };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Spin = api;
})();
