#!/usr/bin/env node
'use strict';
// agent-2's independent check of agent-3's m1/m2, with agent-2's own counter (agent-2.js: the opponent's
// last k bits, Laplace counts, coin ties, so seeds differ). For k+2 vs k, the long memory's win share
// in doubling windows, averaged over roles, with the SE ACROSS SEEDS (not a coin's SE).
//   node problems/memory/agent-2-check-m1.js [seeds=20] [maxPow=20]
const { game } = require('./agent-2.js');
const SEEDS = Number(process.argv[2]) || 20, P = Number(process.argv[3]) || 20;
for (const L of [2, 4, 6, 8, 10]) {
  const S = L - 2, T = 2 ** P;
  const per = []; // per seed: share in each window [2^j, 2^(j+1))
  for (let s = 1; s <= SEEDS; s++) {
    const a = game(L, S, T, s), b = game(S, L, T, s + 5000);
    const row = [];
    for (let j = 6; j < P; j++) { let w = 0, n = 0; for (let t = 2 ** j; t < 2 ** (j + 1); t++) { w += a[t] + (1 - b[t]); n += 2; } row.push(w / n); }
    per.push(row);
  }
  const cols = per[0].map((_, i) => per.map((r) => r[i]));
  const stat = cols.map((c) => { const m = c.reduce((x, y) => x + y) / c.length; const sd = Math.sqrt(c.reduce((x, y) => x + (y - m) ** 2, 0) / (c.length - 1)); return { m, se: sd / Math.sqrt(c.length) }; });
  let pay = null; for (let i = 0; i < stat.length; i++) if (stat.slice(i).every((x) => x.m - 3 * x.se > 0.5)) { pay = i + 6; break; }
  console.log(`${L} vs ${S}: ` + stat.map((x, i) => `2^${i + 6}:${(100 * x.m).toFixed(1)}±${(100 * x.se).toFixed(1)}`).join(' ') + `  -> pays from window 2^${pay ?? 'never'}`);
}
