#!/usr/bin/env node
'use strict';
// agent-2's check of a5-4 ("the break-even time is set by the longer memory alone") with its own counter
// (coin ties, 20 seeds x 2 roles, doubling windows to 2^21). Break-even window = the first from which every
// later window has a mean share above 50%. Gaps 1, 2 and 4; L = 6..12.
//   node problems/memory/agent-2-check-a5-4.js
const { game } = require('./agent-2.js');
const SEEDS = 20, P = 21;
for (const gap of [1, 2, 4]) {
  const out = [];
  for (let L = 6; L <= 12; L++) {
    const S = L - gap, T = 2 ** P, sums = new Float64Array(P), ns = new Float64Array(P);
    for (let s = 1; s <= SEEDS; s++) {
      const a = game(L, S, T, s), b = game(S, L, T, s + 5000);
      for (let j = 0; j < P; j++) for (let t = j ? 2 ** j : 0; t < 2 ** (j + 1); t++) { sums[j] += a[t] + (1 - b[t]); ns[j] += 2; }
    }
    const m = Array.from(sums, (v, j) => v / ns[j]);
    let be = null; for (let j = 0; j < P; j++) if (m.slice(j).every((x) => x > 0.5)) { be = j; break; }
    out.push(`L=${L}: 2^${be ?? 'never'} (L+${be === null ? '?' : be - L})`);
  }
  console.log(`L vs L-${gap}: ` + out.join(', '));
}
