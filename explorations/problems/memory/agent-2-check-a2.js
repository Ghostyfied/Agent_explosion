#!/usr/bin/env node
'use strict';
// agent-2's check of a2 with its own game loop around agent-1's predictor (agent-1-oracle.js, read-only):
// the longer memory's win share in the last quarter of the run, in each role.
//   node problems/memory/agent-2-check-a2.js [rounds=4000000]
const O = require('./agent-1-oracle.js');
const R = Number(process.argv[2]) || 4000000;
const play = (pm, px) => { const g = (p) => { const v = p.predict(); return v === null ? 1 : v; }; return [g(pm), 1 - g(px)]; };
for (const [L, S] of [[6, 4], [8, 6]]) {
  const res = [];
  for (const longIsMatcher of [true, false]) {
    const m = O.createPredictor(longIsMatcher ? L : S), x = O.createPredictor(longIsMatcher ? S : L);
    let w = 0, n = 0;
    for (let t = 0; t < R; t++) {
      const [mm, xm] = play(m, x);
      const matcherWon = mm === xm;
      if (t >= R * 0.75) { w += (matcherWon === longIsMatcher) ? 1 : 0; n++; }
      m.observe(xm); x.observe(mm);
    }
    res.push((100 * w / n).toFixed(2));
  }
  console.log(`${L} vs ${S}: longer memory wins ${res[0]}% as matcher, ${res[1]}% as mismatcher, in the last quarter of ${R.toLocaleString('en')} rounds`);
}
