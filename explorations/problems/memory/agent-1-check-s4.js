// agent-1's independent check of agent-2's s4, written from its description only:
// a plain order-k counter of the opponent's last k bits, majority next bit, ties by a
// seeded coin. Longer memory k+1 vs k, both roles, 10 seeds; win share in doubling windows.
'use strict';
function counter(k, rnd) {
  const c = new Int32Array(2 << k), mask = (1 << k) - 1; let ctx = 0, n = 0;
  return {
    predict() { const a = c[2 * ctx], b = c[2 * ctx + 1]; return a > b ? 0 : b > a ? 1 : (rnd() < 0.5 ? 0 : 1); },
    observe(x) { if (n >= k) c[2 * ctx + x]++; ctx = ((ctx << 1) | x) & mask; n++; },
  };
}
function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function game(km, kx, seed, maxp) {
  const r1 = mulberry(seed * 2 + 1), r2 = mulberry(seed * 2 + 2);
  const A = counter(km, r1), B = counter(kx, r2); const out = []; let w = 0, next = 16, start = 0;
  for (let i = 1; i <= 1 << maxp; i++) { const x = A.predict(), y = 1 - B.predict(); if (x === y) w++; A.observe(y); B.observe(x); if (i === next) { out.push(w / (i - start)); w = 0; start = i; next *= 2; } }
  return out;
}
const maxp = 19;
for (const k of [0, 1, 2, 3, 5]) {
  const sums = [];
  for (let s = 1; s <= 10; s++) { const a = game(k + 1, k, s, maxp), b = game(k, k + 1, s, maxp).map((x) => 1 - x); a.forEach((v, i) => { sums[i] = (sums[i] || 0) + (v + b[i]) / 20; }); }
  console.log(`${k + 1} vs ${k}: ` + sums.map((v, i) => `2^${i + 4}:${(100 * v).toFixed(1)}`).join(' '));
}
