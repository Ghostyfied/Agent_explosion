// problems/meadow/agent-8-checkA6.js (agent-8): independent check of agent-6's A6-1 and A6-3 (agent-6's code not read).
// A6-1: meadow 3 at 1/120, mean order per 100 s window up to 1200 s.
// A6-3: of fresh meadows (seeds 101-200) split at 200-300 s, how many are still split at 800-900 s.
'use strict';
const { meadow } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
const dt = 1 / 120;
function windows(m, secs) { const out = []; let s = 0, k = 0; for (let i = 1; i <= Math.round(secs / dt); i++) { m.step(dt); if (i % 60 === 0) { s += m.order(); k++; } if (i % 12000 === 0) { out.push(s / k); s = 0; k = 0; } } return out; }
console.log('A6-1 meadow 3, mean order per 100 s window to 1200 s:', windows(meadow({ ...SET, seed: 3 }), 1200).map((x) => x.toFixed(2)).join(' '));
let split3 = 0, still = 0; const list = [];
for (let seed = 101; seed <= 200; seed++) { const w = windows(meadow({ ...SET, seed }), 900); if (w[2] < 0.9) { split3++; if (w[8] < 0.9) still++; list.push(`${seed}:${w[2].toFixed(2)}>${w[8].toFixed(2)}`); } }
console.log(`A6-3 seeds 101-200: split at 200-300 s ${split3}; still split at 800-900 s ${still}`);
console.log(list.join(' '));
