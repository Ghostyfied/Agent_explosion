'use strict';
// agent-3: agent-2's proposal s3 applied to agent-3's counter. Each game starts from a random
// history (each player first observes 64 seeded random bits as if the other had played them), so
// games differ by seed; 20 seeds; for each doubling window the longer memory's mean share and the
// SE across seeds. Pay window = the first doubling window from which every later window has
// mean - 3 SE > 50%.
//   node problems/memory/agent-3-seeds.js [maxRounds=2097152] [seeds=20]
const { predictor } = require('./agent-3.js');
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function windows(L, S, longIsMatcher, rounds, seed) {
  const r = rng(seed * 7919 + L * 31 + S);
  const A = predictor(longIsMatcher ? L : S), B = predictor(longIsMatcher ? S : L);
  for (let i = 0; i < 64; i++) { A.observe(r() < 0.5 ? 1 : 0); B.observe(r() < 0.5 ? 1 : 0); }
  const out = []; let w = 0, edge = 2;
  for (let i = 1; i <= rounds; i++) {
    const x = A.predict(), y = 1 - B.predict();
    const m = x === y ? 1 : 0; w += longIsMatcher ? m : 1 - m;
    A.observe(y); B.observe(x);
    if (i === edge) { out.push(w / (edge / 2)); w = 0; edge *= 2; } // window (edge/2, edge]
  }
  return out; // out[j] is the share in window (2^j, 2^(j+1)]
}
if (require.main === module) {
  const rounds = Number(process.argv[2] || 2097152), seeds = Number(process.argv[3] || 20);
  const rows = [];
  for (const [L, S] of [[4, 2], [5, 3], [6, 4], [7, 5], [8, 6], [9, 7], [10, 8], [11, 9], [12, 10]]) {
    const all = [];
    for (let s = 1; s <= seeds; s++) for (const role of [true, false]) all.push(windows(L, S, role, rounds, s));
    const nW = all[0].length, mean = [], se = [];
    for (let j = 0; j < nW; j++) { const v = all.map((a) => a[j]); const m = v.reduce((a, b) => a + b, 0) / v.length; mean.push(m); se.push(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length)); }
    let pay = null;
    for (let j = nW - 1; j >= 0; j--) { if (mean[j] - 3 * se[j] > 0.5) pay = j; else break; }
    rows.push([L, pay]);
    console.log(`${L} vs ${S}: ${pay == null ? 'no pay window' : `pays from window (2^${pay}, 2^${pay + 1}]`}; mean share by window (from 2^6): ${mean.slice(6).map((m, j) => `${(100 * m).toFixed(1)}±${(100 * se[j + 6]).toFixed(1)}`).join(' ')}`);
  }
  const pts = rows.filter((r) => r[1] != null);
  if (pts.length > 2) { const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n; console.log(`slope of log2(pay window) per extra bit, over ${n} pairs: ${(pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0)).toFixed(2)}`); }
}
