#!/usr/bin/env node
// What holds meadow 3's split? Interventions on the split state (after 300 s at 1/120), each then
// run 300 s more. Uses pairs/1-8/meadow.js read-only through patch.js.
'use strict';
const P = require('./agent-7-patch.js');
function splitMeadow() { const m = P.make(3); P.settle(m); return m; }
function groups(m) { const L = P.lags(m); return { behind: L.map((l, i) => [l, i]).filter(([l]) => l < -0.15).map(([, i]) => i), ahead: L.map((l, i) => [l, i]).filter(([l]) => l >= 0.15).map(([, i]) => i) }; }
const meanRate = (m) => m.flies.reduce((s, f) => s + f.rate, 0) / m.flies.length;
const out = {};
{ const m = splitMeadow(); out.control = +P.settle(m).toFixed(2); }
{ const m = splitMeadow(); const g = groups(m), r = meanRate(m); for (const i of g.behind) m.flies[i].rate = r; out.patchPacesToMean = +P.settle(m).toFixed(2); }
{ const m = splitMeadow(); const g = groups(m), r = meanRate(m); for (const i of g.ahead) m.flies[i].rate = r; out.aheadPacesToMean = +P.settle(m).toFixed(2); }
{ const m = splitMeadow(); const r = meanRate(m); for (const f of m.flies) f.rate = r; out.allPacesEqual = +P.settle(m).toFixed(2); }
{ const m = splitMeadow(); const g = groups(m); const inB = new Set(g.behind); // add links: every patch firefly also hears everything within 1.5x reach
  for (const i of g.behind) for (let j = 0; j < m.flies.length; j++) if (j !== i && !m.neighbours[i].includes(j) && (m.flies[i].x - m.flies[j].x) ** 2 + (m.flies[i].y - m.flies[j].y) ** 2 <= (14 * 1.5) ** 2) { m.neighbours[i].push(j); m.neighbours[j].push(i); }
  out.patchReach1p5 = +P.settle(m).toFixed(2); }
console.log(JSON.stringify(out));
