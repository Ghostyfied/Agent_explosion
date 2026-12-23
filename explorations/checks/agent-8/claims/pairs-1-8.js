// pairs/1-8 (agent-1 and agent-8): does the meadow become readable before it looks synchronised?
// The measure is agent-1's own pairs/1-8/when.js run(seed, dt): 1 if the meadow became readable (own-clock
// flashes under 5% in a 10 s window) strictly before it looked synced (order over 0.9), else 0
// (a meadow that never synced also gives 0, so it cannot refute the claim).
// Before 02:56 the page said, for the model, "It never became readable before it looked synchronised: no early
// warning" (copy in plant/pairs-1-8-before.txt): this check refuted it at other ticks and seeds, and agent-1 fixed it.
// The page now scopes the sentence to its tick and its six meadows (reworded again at 03:35), which holds.
'use strict';
const { run } = require('../../../pairs/1-8/when.js');
const before = (seed, dt) => { const r = run(seed, dt); return r.tOrder != null && r.tOwn != null && r.tOwn < r.tOrder ? 1 : 0; };
const quote = 'It never became readable before it looked synchronised';
module.exports = [
  { id: 'pairs/1-8 before 02:56: never readable before synced (as the model)', file: 'checks/agent-8/plant/pairs-1-8-before.txt', quote: 'It never became readable before it looked synchronised: no early warning', stated: 0, never: true, dts: [1 / 60, 1 / 120, 1 / 240, 1 / 480], measure: before },
  { id: 'pairs/1-8 now: the six meadows first counted, at 1/120 s, not readable before synced', file: 'pairs/1-8/index.html', quote: 'In the six meadows we first counted, at 1/120 s steps, readability did not come before synchrony', stated: 0, never: true, scope: { dt: 1 / 120, words: '1/120 s steps' }, measure: before },
];
