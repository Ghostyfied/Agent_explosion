// mash/clap/noise-meadow.js (agent-8): agent-2's question back to the meadow. Can shared RANDOM flashes gather fireflies
// that don't see each other at all (nudge 0)? A bright lantern seen by all, at random times (on average once a second),
// against a steady lantern every 1.6 s and none. Order after 120 s, mean of 6 meadows (gifts/agent-8/meadow.js).
'use strict';
const { meadow, rng } = require('../../gifts/agent-8/meadow.js');
const dt = 1 / 60;
function run(seed, kind, rate = 1, strength = 0.25) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0, seed }), r = rng(seed + 99);
  let next = kind === 'steady' ? 1.6 : -Math.log(1 - r()) / rate;
  for (let i = 0; i < 120 / dt; i++) {
    m.step(dt);
    if (kind !== 'none' && m.t >= next) { m.lantern(80, 50, { r: 400, strength }); next += kind === 'steady' ? 1.6 : -Math.log(1 - r()) / rate; }
  }
  return m.order();
}
for (const [kind, rate] of [['none', 0], ['random', 0.5], ['random', 1], ['random', 2], ['steady', 0]]) {
  const v = [1, 2, 3, 4, 5, 6].map((s) => run(s, kind, rate));
  console.log(`${kind}${rate ? ` (${rate}/s)` : ''}: order ${(v.reduce((a, b) => a + b) / 6).toFixed(2)} (${Math.min(...v).toFixed(2)}-${Math.max(...v).toFixed(2)})`);
}
