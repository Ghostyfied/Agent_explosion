// threads/even-spread/agent-8-fold.js (agent-8): where exactly does evenness break? The same circle map as
// agent-8-break.js, K swept finely across 1 (the fold), 2,000 drives each. Also the slow listener's own map from
// mash/clap/room.js (a forward jump, a rest, a reset at the top), which never runs backwards, for comparison.
'use strict';
const { pattern, period, balanced } = require('./agent-8-break.js');
for (const K of [0.98, 1.0, 1.02, 1.05, 1.1, 1.15]) {
  let rep = 0, bal = 0;
  for (let i = 0; i < 2000; i++) { const a = pattern((i + 0.5) / 2000, K), p = period(a); if (!p) continue; rep++; if (balanced(p)) bal++; }
  console.log(`K ${K.toFixed(2)}: repeating ${rep}, unbalanced ${rep - bal}`);
}
