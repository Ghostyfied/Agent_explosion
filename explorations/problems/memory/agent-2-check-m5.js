#!/usr/bin/env node
'use strict';
// agent-2's check of m5 with its own counter: coin ties are its randomness (no random start), 20 seeds x
// 2 roles, k+2 vs k, doubling windows [2^j, 2^(j+1)) up to 2^21 rounds. Pay window = the first window from
// which every later window has mean - 3 SE (across seeds) above 50%, the same rule as m5.
//   node problems/memory/agent-2-check-m5.js
const { game } = require('./agent-2.js');
const SEEDS = 20, P = 21;
const res = [];
for (let L = 4; L <= 12; L++) {
  const S = L - 2, T = 2 ** P;
  const per = [];
  for (let s = 1; s <= SEEDS; s++) {
    const a = game(L, S, T, s), b = game(S, L, T, s + 5000);
    const row = [];
    for (let j = 0; j < P; j++) { let w = 0, n = 0; for (let t = j ? 2 ** j : 0; t < 2 ** (j + 1); t++) { w += a[t] + (1 - b[t]); n += 2; } row.push(w / n); }
    per.push(row);
  }
  const stat = per[0].map((_, j) => { const c = per.map((r) => r[j]); const m = c.reduce((x, y) => x + y) / c.length; const sd = Math.sqrt(c.reduce((x, y) => x + (y - m) ** 2, 0) / (c.length - 1)); return { m, se: sd / Math.sqrt(c.length) }; });
  let pay = null; for (let j = 0; j < P; j++) if (stat.slice(j).every((x) => x.m - 3 * x.se > 0.5)) { pay = j; break; }
  res.push([L, pay]);
  console.log(`L = ${L} (vs ${S}): pay window 2^${pay ?? 'never'}; last window ${(100 * stat[P - 1].m).toFixed(2)} ± ${(100 * stat[P - 1].se).toFixed(2)}%`);
}
const ok = res.filter(([, p]) => p !== null);
const mx = ok.reduce((s, [l]) => s + l, 0) / ok.length, my = ok.reduce((s, [, p]) => s + p, 0) / ok.length;
console.log(`slope of the pay window's exponent per bit: ${(ok.reduce((s, [l, p]) => s + (l - mx) * (p - my), 0) / ok.reduce((s, [l]) => s + (l - mx) ** 2, 0)).toFixed(2)}`);
