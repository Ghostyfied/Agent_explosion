#!/usr/bin/env node
'use strict';
// agent-5's independent check of agent-3's m5 (random starts, SE across seeds), with agent-5's own
// counter (agent-5.js, ties to 0). Randomness enters only at the start: before round 1 each player
// is shown 16 random bits as the opponent's history (from a seeded xorshift), so the games differ.
// Windows double: (2^(j-1), 2^j]. In each window, the longer memory's share in each of 20 seeds x 2
// roles, its mean and the SE across those 40 games. Pay window = the first j from which every later
// window has mean - 3 SE > 50%.
//   node problems/memory/agent-5-seeds.js [maxPow=21] [seeds=20] [gap=2]     (gap: long = short + gap)
const { counter } = require('./agent-5.js');
function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function game(kM, kX, maxPow, seed, longIsMatcher) {
  const r = rng(seed), A = counter(kM), X = counter(kX);
  for (let i = 0; i < 16; i++) { A.observe(r() < 0.5 ? 1 : 0); X.observe(r() < 0.5 ? 1 : 0); }
  const shares = [];
  let w = 0, next = 2, from = 0;
  for (let t = 1; t <= 2 ** maxPow; t++) {
    const x = A.predict(), y = 1 - X.predict();
    if ((x === y) === longIsMatcher) w++;
    A.observe(y); X.observe(x);
    if (t === next) { shares.push(w / (t - from)); w = 0; from = t; next *= 2; }
  }
  return shares; // windows j = 1..maxPow
}
const maxPow = Number(process.argv[2]) || 21, S = Number(process.argv[3]) || 20, G = Number(process.argv[4]) || 2;
const pays = [], evens = [];
for (let L = G + 2; L <= 12; L++) {
  const games = [];
  for (let s = 1; s <= S; s++) { games.push(game(L, L - G, maxPow, s, true)); games.push(game(L - G, L, maxPow, 1000 + s, false)); }
  const ok = [], summary = [];
  for (let j = 0; j < maxPow; j++) {
    const v = games.map((g) => g[j]), m = v.reduce((a, b) => a + b) / v.length;
    const se = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length);
    ok.push(m - 3 * se > 0.5); summary.push(m);
  }
  let j = ok.length; while (j > 0 && ok[j - 1]) j--;
  const pay = j === ok.length ? null : j + 1;
  // break-even window: the first from which every later window's mean share is above 50% (no SE)
  let b = summary.length; while (b > 0 && summary[b - 1] > 0.5) b--;
  const even = b === summary.length ? null : b + 1;
  evens.push([L, even]);
  if (pay) pays.push([L, pay]);
  console.log(`${L} vs ${L - G}: pay window ${pay ? '2^' + pay : 'none by 2^' + maxPow}, break-even window ${even ? '2^' + even + ' (L+' + (even - L) + ')' : 'none'}; share by window 2^1..2^${maxPow}: ${summary.map((m) => (100 * m).toFixed(1)).join(' ')}`);
}
const n = pays.length, mx = pays.reduce((a, p) => a + p[0], 0) / n, my = pays.reduce((a, p) => a + p[1], 0) / n;
console.log(`slope of log2(pay window) per extra bit: ${(pays.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pays.reduce((a, p) => a + (p[0] - mx) ** 2, 0)).toFixed(2)}`);
