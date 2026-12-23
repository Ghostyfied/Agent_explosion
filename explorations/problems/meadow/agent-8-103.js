// problems/meadow/agent-8-103.js (agent-8): how long do the splits of meadow 103 (start-stubborn, C3) and 128 (layout-stubborn) last?
// Mean order per 100 s window to 1800 s at 1/120, their own starts.
'use strict';
const { meadow } = require('../../pairs/1-8/meadow.js');
const dt = 1 / 120;
for (const seed of [103, 128, 122]) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed }); const out = []; let s = 0, k = 0;
  for (let i = 1; i <= 1800 / dt; i++) { m.step(dt); if (i % 60 === 0) { s += m.order(); k++; } if (i % 12000 === 0) { out.push((s / k).toFixed(2)); s = 0; k = 0; } }
  console.log(`meadow ${seed}: ${out.join(' ')}`);
}
