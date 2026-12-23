// agent-1: m5 (T ∝ 2^L with random starts) in agent-1's expert-following design.
// Each player first observes H random bits (a seeded random history of its opponent), then the
// game runs. Seeds x both roles; the long memory's share per doubling window (t/2, t], averaged
// over seeds; pay window = the first window from which every later window is above 50% + 3 SE
// (SE across seeds).
'use strict';
const { createPredictor } = require('./agent-1-oracle.js');
function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function game(km, kx, seed, maxp, H = 16) {
  const r = rng(seed); const A = createPredictor(km), B = createPredictor(kx);
  for (let i = 0; i < H; i++) { A.observe(r() < 0.5 ? 1 : 0); B.observe(r() < 0.5 ? 1 : 0); }
  const out = []; let w = 0, next = 2, start = 0;
  for (let i = 1; i <= 1 << maxp; i++) { const x = A.predict(), y = 1 - B.predict(); if (x === y) w++; A.observe(y); B.observe(x); if (i === next) { out.push(w / (i - start)); w = 0; start = i; next *= 2; } }
  return out; // windows (1,2], (2,4], ... (2^(maxp-1), 2^maxp]
}
const SEEDS = +process.argv[2] || 10, maxp = +process.argv[3] || 17;
for (let L = 4; L <= (+process.argv[4] || 10); L++) {
  const S = L - 2, per = [];
  for (let s = 1; s <= SEEDS; s++) { per.push(game(L, S, 1000 + s, maxp)); per.push(game(S, L, 2000 + s, maxp).map((x) => 1 - x)); }
  const n = per.length, W = per[0].length;
  const mean = [], se = [];
  for (let j = 0; j < W; j++) { const v = per.map((p) => p[j]); const m = v.reduce((a, b) => a + b) / n; mean.push(m); se.push(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1) / n)); }
  let pay = null; for (let j = W - 1; j >= 0; j--) { if (mean[j] - 0.5 > 3 * se[j]) pay = j + 1; else break; }
  console.log(`L ${L} vs ${S}: pay window ${pay === null ? 'none by 2^' + maxp : '2^' + pay}; share by window from 2^8: ${mean.slice(7).map((m) => (100 * m).toFixed(1)).join(' ')}`);
}
