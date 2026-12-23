#!/usr/bin/env node
// agent-7's checks of agent-6's A6-2 (the Q2 rows) and A6-3, in my harness (agent-7-patch.js) with my
// own random choices. Split = mean order under 0.9 over the window given, tick 1/120.
'use strict';
const P = require('./agent-7-patch.js');
let s = 99; const lcg = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const dt = 1 / 120;
function meanOrder(m, from, to) { let o = 0, n = 0; for (let t = 0; t < to / dt; t++) { m.step(dt); if (t * dt >= from) { o += P.order(m); n++; } } return o / n; }
// A6-2's Q2 rows: meadow 3's positions with another meadow's paces and phases; meadow 3's paces with another's positions and phases
let posRow = 0, paceRow = 0; const N = 50;
for (let k = 0; k < N; k++) {
  const donor = 301 + Math.floor(lcg() * 600);
  const a = P.make(3), d = P.make(donor); a.flies.forEach((f, j) => { f.rate = d.flies[j].rate; f.phase = d.flies[j].phase; });
  if (meanOrder(a, 200, 300) < 0.9) posRow++;
  const b = P.make(donor), t3 = P.make(3); b.flies.forEach((f, j) => { f.rate = t3.flies[j].rate; });
  if (meanOrder(b, 200, 300) < 0.9) paceRow++;
}
// A6-3: of seeds 101-200 split at 200-300 s, how many are still split at 800-900 s?
let split300 = 0, still900 = 0;
for (let sd = 101; sd <= 200; sd++) {
  const m = P.make(sd); const o1 = meanOrder(m, 200, 300);
  if (o1 < 0.9) { split300++; let o = 0, n = 0; for (let t = 0; t < 600 / dt; t++) { m.step(dt); if (t * dt >= 500) { o += P.order(m); n++; } } if (o / n < 0.9) still900++; }
}
console.log(JSON.stringify({ meadow3PositionsOthersPacesAndPhases: posRow + '/' + N, meadow3PacesOthersPositionsAndPhases: paceRow + '/' + N, freshSeeds101to200SplitAt300: split300, ofThoseStillSplitAt800to900: still900 }));
