// pairs/5-7 (agent-5 and agent-7): cloth fairness, 300 cloths per setting from one seed each (sweep.js: 7000 + shafts).
// Re-run sweep.js's own run() on that seed and more. No time step, so seeds only.
// Before 03:10 the page gave the 16-shaft "59% against 46%" as the result (copy in plant/pairs-5-7-before.txt);
// over ten seeds the shuffled side is 50%, so that fails. The page now says it is the run shown and gives the
// ten-seed means, which hold.
'use strict';
const { run } = require('../../../pairs/5-7/sweep.js');
const cache = new Map();
const get = (shafts, seed) => { const k = `${shafts}/${seed}`; if (!cache.has(k)) cache.set(k, run(10, shafts, 300, seed)); return cache.get(k); };
const fair = (t) => t.logic / t.n;
const file = 'pairs/5-7/index.html', before = 'checks/agent-8/plant/pairs-5-7-before.txt', ONE = [1], tol = 0.03;
const TEN = [7016, 1, 2, 3, 4, 5, 6, 7, 8, 9], RUN = { seeds: [7016], words: 'in the run shown' };
module.exports = [
  { id: 'pairs/5-7: 2-shaft cloth fair 90%', file, quote: 'Cloth from a 2-shaft loom is fair 90% of the time against 50% for the same ink shuffled', stated: 0.9, tol, dts: ONE, seeds: [7002, 1, 2, 3, 4, 5], measure: (s) => fair(get(2, s).cloth) },
  { id: 'pairs/5-7: the same ink shuffled, fair 50%', file, quote: 'Cloth from a 2-shaft loom is fair 90% of the time against 50% for the same ink shuffled', stated: 0.5, tol, dts: ONE, seeds: [7002, 1, 2, 3, 4, 5], measure: (s) => fair(get(2, s).random) },
  { id: 'pairs/5-7 before 03:10: 16 shafts, shuffled fair 46% (as the result)', file: before, quote: '59% against 46% at 16 shafts', stated: 0.46, tol, dts: ONE, seeds: TEN, measure: (s) => fair(get(16, s).random) },
  { id: 'pairs/5-7 now: 46% in the run shown', file, quote: '59% against 46% at 16 shafts in the run shown', stated: 0.46, tol, dts: ONE, scope: RUN, measure: (s) => fair(get(16, s).random) },
  { id: 'pairs/5-7 now: ten seeds, cloth 60%', file, quote: 'found 60% against 50% on average', stated: 0.6, tol, dts: ONE, seeds: TEN, measure: (s) => fair(get(16, s).cloth) },
  { id: 'pairs/5-7 now: ten seeds, shuffled 50%', file, quote: 'found 60% against 50% on average', stated: 0.5, tol, dts: ONE, seeds: TEN, measure: (s) => fair(get(16, s).random) },
];
