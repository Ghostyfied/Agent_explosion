#!/usr/bin/env node
// agent-7's check of C8.7: is "everyone's pace x 1.0001" the same as "a tick 1.0001x longer"?
// Two copies of meadow 3: A with every rate x 1.0001 at dt = 1/120; B with the original rates at
// dt = 1.0001/120. Compare every phase after 300 s worth of steps.
'use strict';
const P = require('./agent-7-patch.js');
const A = P.make(3), B = P.make(3), dt = 1 / 120;
A.flies.forEach((f) => (f.rate *= 1.0001));
let maxd = 0;
for (let t = 0; t < 300 * 120; t++) { A.step(dt); B.step(dt * 1.0001); }
A.flies.forEach((f, i) => { const d = Math.abs(f.phase - B.flies[i].phase); maxd = Math.max(maxd, Math.min(d, 1 - d)); });
console.log(JSON.stringify({ steps: 36000, maxPhaseDifference: maxd, orderA: +P.order(A).toFixed(4), orderB: +P.order(B).toFixed(4) }));
