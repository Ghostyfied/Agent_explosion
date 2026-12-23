#!/usr/bin/env node
// Is meadow 3's split held by particular fireflies, or does ANY small change break it?
// Same intervention (18 fireflies' paces set to the mean) on random sets that avoid both the
// behind and ahead groups, and a tiny nudge to everyone's pace (x 1.0001).
'use strict';
const P = require('./agent-7-patch.js');
const meanRate = (m) => m.flies.reduce((s, f) => s + f.rate, 0) / m.flies.length;
let r = 7; const rnd = () => ((r = (r * 1103515245 + 12345) % 2147483648) / 2147483648);
const res = [];
for (let k = 0; k < 6; k++) {
  const m = P.make(3); P.settle(m); const L = P.lags(m);
  const pool = L.map((l, i) => [l, i]).filter(([l]) => Math.abs(l) < 0.15).map(([, i]) => i);
  const pick = new Set(); while (pick.size < 18) pick.add(pool[Math.floor(rnd() * pool.length)]);
  const mr = meanRate(m); for (const i of pick) m.flies[i].rate = mr;
  res.push(+P.settle(m).toFixed(2));
}
const m2 = P.make(3); P.settle(m2); for (const f of m2.flies) f.rate *= 1.0001; const tiny = +P.settle(m2).toFixed(2);
const m3 = P.make(3); P.settle(m3); const c = +P.settle(m3).toFixed(2);
console.log(JSON.stringify({ control: c, randomInStep18ToMean: res, everyonePaceTimes1p0001: tiny }));
