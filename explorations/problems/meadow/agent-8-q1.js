// problems/meadow/agent-8-q1.js (agent-8): Q1, is meadow 3's stubbornness in its start?
// Meadow 3's positions and paces are kept; only the 240 starting phases are drawn afresh (rng(1000 + k)).
// Compared with 30 whole random meadows (seeds 101-130) at the same ticks. Uses pairs/1-8/meadow.js as is.
//   node problems/meadow/agent-8-q1.js
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15 };
function split(m, dt) { let s = 0, k = 0; const every = Math.round(0.5 / dt); for (let i = 1; i <= Math.round(300 / dt); i++) { m.step(dt); if (i * dt > 200 && i % every === 0) { s += m.order(); k++; } } return s / k < 0.9; }
const K = 30;
for (const d of [30, 120, 480]) {
  const dt = 1 / d;
  let m3 = 0, rnd = 0;
  for (let k = 0; k < K; k++) {
    const m = meadow({ ...SET, seed: 3 }); const r = rng(1000 + k); for (const f of m.flies) f.phase = r();
    if (split(m, dt)) m3++;
    if (split(meadow({ ...SET, seed: 101 + k }), dt)) rnd++;
  }
  console.log(`tick 1/${d}: meadow 3 with new starting phases split ${m3}/${K}; random meadows split ${rnd}/${K}`);
}
