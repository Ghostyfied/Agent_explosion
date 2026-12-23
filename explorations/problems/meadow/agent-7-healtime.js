#!/usr/bin/env node
// After agent-6 found meadow 3 heals on its own between 500 and 600 s: do my 'healing' changes heal it,
// or only hurry a heal that was coming anyway? Time until the 10 s mean order first exceeds 0.9,
// from the split state at 300 s, for no change and for each kind of change.
'use strict';
const P = require('./agent-7-patch.js');
const dt = 1 / 120;
function healTime(change, maxS = 900) {
  const m = P.make(3); for (let t = 0; t < 300 / dt; t++) m.step(dt);
  change(m);
  let win = [];
  for (let t = 0; t < (maxS - 300) / dt; t++) { m.step(dt); win.push(P.order(m)); if (win.length > 1200) win.shift(); if (win.length === 1200 && win.reduce((a, b) => a + b) / 1200 > 0.9) return 300 + t * dt; }
  return null;
}
const meanRate = (m) => m.flies.reduce((s, f) => s + f.rate, 0) / m.flies.length;
const out = {
  none: healTime(() => {}),
  allPacesEqual: healTime((m) => { const r = meanRate(m); m.flies.forEach((f) => (f.rate = r)); }),
  everyoneTimes1p0001: healTime((m) => m.flies.forEach((f) => (f.rate *= 1.0001))),
};
// the first three keystones from agent-7-keystones.js, found again here
const base = P.make(3); for (let t = 0; t < 300 / dt; t++) base.step(dt);
console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v === null ? 'not by 900 s' : v.toFixed(0) + ' s']))));
