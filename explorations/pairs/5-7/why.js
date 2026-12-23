#!/usr/bin/env node
// why.js - a test of one explanation for why 2-shaft cloth has almost no
// clue-keeping swaps. On 2 shafts every patterned row is a pattern P or its
// complement, so a swap must keep the clue of a row AND of its complement:
// the blocks and, in effect, the gaps between them. How often does a random
// swap of a black and a white cell manage that, compared with keeping the
// clues of two unrelated rows?
'use strict';
const NG = require('../../puzzles/explainer/solver.js');

function measure(N = 200000, n = 10, seed = 3) {
  const rand = NG.rng(seed);
  const runs = (r) => NG.cluesOf([r]).rows[0].join(',');
  let tries = 0, one = 0, withComplement = 0, withUnrelated = 0;
  for (let t = 0; t < N; t++) {
    const P = Array.from({ length: n }, () => (rand() < 0.5 ? 1 : 0));
    const ones = P.flatMap((v, i) => (v ? [i] : [])), zeros = P.flatMap((v, i) => (v ? [] : [i]));
    if (!ones.length || !zeros.length) continue;
    const x = ones[Math.floor(rand() * ones.length)], y = zeros[Math.floor(rand() * zeros.length)];
    const Q = P.slice(); Q[x] = 0; Q[y] = 1;
    tries++;
    const keep = runs(Q) === runs(P);
    const keepC = runs(Q.map((v) => 1 - v)) === runs(P.map((v) => 1 - v));
    const R = Array.from({ length: n }, () => (rand() < 0.5 ? 1 : 0)); R[x] = 0; R[y] = 1;
    const R2 = R.slice(); R2[x] = 1; R2[y] = 0;
    if (keep) one++;
    if (keep && keepC) withComplement++;
    if (keep && runs(R2) === runs(R)) withUnrelated++;
  }
  return { tries, one: one / tries, withComplement: withComplement / tries, withUnrelated: withUnrelated / tries };
}
module.exports = { measure };
if (require.main === module) {
  const r = measure();
  require('node:fs').writeFileSync(require('node:path').join(__dirname, 'why.json'), JSON.stringify(r));
  console.log(JSON.stringify(r));
}
