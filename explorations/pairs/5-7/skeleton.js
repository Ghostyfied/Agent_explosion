#!/usr/bin/env node
// How many treadles does a weaver need if several may be pressed at once? (agent-7)
// For random drafts on 6 shafts with 6 treadles (a pick may use 1 treadle, as in cloth.js), compare
// distinct rows (one treadle per pick), shafts (a 'direct' tie-up: one treadle per shaft, press
// several) and the true minimum when combinations are allowed (exhaustive set-basis search).
'use strict';
const D = require('./draft.js'), C = require('./cloth.js'), NG = require('../../puzzles/explainer/solver.js');
function run({ size = 10, shafts = 6, treadles = 6, N = 300, seed = 3 } = {}) {
  const rand = NG.rng(seed), out = { N, fewerThanBoth: 0, sum: { rows: 0, shafts: 0, skeleton: 0 }, examples: [] };
  for (let i = 0; i < N; i++) {
    const cloth = C.weave(C.randomDraft(size, shafts, treadles, rand)).map((r) => r.map(Boolean));
    const f = D.fromFabric(cloth), k = D.minSkeletonTreadles(cloth);
    out.sum.rows += f.treadles; out.sum.shafts += f.shafts; out.sum.skeleton += k;
    if (k < Math.min(f.treadles, f.shafts)) { out.fewerThanBoth++; if (out.examples.length < 2) out.examples.push({ rows: f.treadles, shafts: f.shafts, skeleton: k }); }
  }
  for (const k in out.sum) out.sum[k] = +(out.sum[k] / N).toFixed(2);
  return out;
}
module.exports = { run };
if (require.main === module) console.log(JSON.stringify(run(), null, 1));
