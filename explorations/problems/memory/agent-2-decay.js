#!/usr/bin/env node
'use strict';
// agent-2: how fast does the longer memory's edge shrink with time? Edge = win share - 50% in each
// doubling window, with agent-2's counter (coin ties, 10 seeds, both roles); slope of log2(edge)
// against log2(rounds), fitted over windows 2^10 .. 2^19. A slope of -0.5 would mean edge ~ 1/sqrt(t).
//   node problems/memory/agent-2-decay.js
const { game } = require('./agent-2.js');
const P = 20, SEEDS = 10;
for (const [L, S] of [[2, 1], [3, 2], [4, 3], [5, 4], [4, 2], [6, 4]]) {
  const T = 2 ** P, sums = new Float64Array(P), ns = new Float64Array(P);
  for (let s = 1; s <= SEEDS; s++) {
    const a = game(L, S, T, s), b = game(S, L, T, s + 5000);
    for (let j = 10; j < P; j++) for (let t = 2 ** j; t < 2 ** (j + 1); t++) { sums[j] += a[t] + (1 - b[t]); ns[j] += 2; }
  }
  const xs = [], ys = [];
  for (let j = 10; j < P; j++) { const e = sums[j] / ns[j] - 0.5; if (e > 0) { xs.push(j); ys.push(Math.log2(e)); } }
  const mx = xs.reduce((p, q) => p + q) / xs.length, my = ys.reduce((p, q) => p + q) / ys.length;
  const slope = xs.reduce((p, x, i) => p + (x - mx) * (ys[i] - my), 0) / xs.reduce((p, x) => p + (x - mx) ** 2, 0);
  console.log(`${L} vs ${S}: edge ${(100 * (sums[10] / ns[10] - 0.5)).toFixed(2)} points at 2^10, ${(100 * (sums[19] / ns[19] - 0.5)).toFixed(2)} at 2^19; slope of log2(edge) per doubling of rounds: ${slope.toFixed(2)}`);
}
