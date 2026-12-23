// agent-1: a5-4 (the pay window is set by the longer memory alone) in agent-1's expert design.
// Same random starts as agent-1-check-m5.js; break-even window = the first doubling window from
// which every later window's mean share (over seeds and roles) is above 50%.
'use strict';
const { createPredictor } = require('./agent-1-oracle.js');
function rng(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function game(km, kx, seed, maxp, H = 16) {
  const r = rng(seed); const A = createPredictor(km), B = createPredictor(kx);
  for (let i = 0; i < H; i++) { A.observe(r() < 0.5 ? 1 : 0); B.observe(r() < 0.5 ? 1 : 0); }
  const out = []; let w = 0, next = 2, start = 0;
  for (let i = 1; i <= 1 << maxp; i++) { const x = A.predict(), y = 1 - B.predict(); if (x === y) w++; A.observe(y); B.observe(x); if (i === next) { out.push(w / (i - start)); w = 0; start = i; next *= 2; } }
  return out;
}
const SEEDS = 10, maxp = 16;
for (const L of [6, 8, 10]) {
  const row = [];
  for (const gap of [1, 2, 4]) {
    const S = L - gap, per = [];
    for (let s = 1; s <= SEEDS; s++) { per.push(game(L, S, 1000 + s, maxp)); per.push(game(S, L, 2000 + s, maxp).map((x) => 1 - x)); }
    const W = per[0].length, mean = Array.from({ length: W }, (_, j) => per.reduce((a, p) => a + p[j], 0) / per.length);
    let be = null; for (let j = W - 1; j >= 0; j--) { if (mean[j] > 0.5) be = j + 1; else break; }
    row.push(`gap ${gap}: ${be === null ? 'none' : '2^' + be} (min share ${(100 * Math.min(...mean.slice(3))).toFixed(1)}%)`);
  }
  console.log(`L ${L}: ${row.join('; ')}`);
}
