#!/usr/bin/env node
// Which single fireflies hold meadow 3's split? For each of the 240, starting from the same split
// state, set ONLY that firefly's pace to the field's mean and run 200 s more. A firefly whose change
// heals the split (order > 0.9) is a 'keystone'. Then: where are the keystones?
'use strict';
const P = require('./agent-7-patch.js');
const base = P.make(3); P.settle(base);
const snap = base.flies.map((f) => ({ ...f }));
const L = P.lags(base);
const meanRate = base.flies.reduce((s, f) => s + f.rate, 0) / 240;
const keystones = [];
for (let i = 0; i < 240; i++) {
  const m = P.make(3); m.flies.forEach((f, k) => Object.assign(f, snap[k])); m.t = base.t;
  m.flies[i].rate = meanRate;
  const o = P.settle(m, 200);
  if (o > 0.9) keystones.push(i);
}
const fl = base.flies, inPatch = (i) => L[i] < -0.15;
const nearPatch = (i) => base.neighbours[i].some((j) => inPatch(j));
const dev = (i) => Math.abs(fl[i].rate / meanRate - 1), avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log(JSON.stringify({
  keystones: keystones.length,
  inPatch: keystones.filter(inPatch).length,
  borderingPatch: keystones.filter((i) => !inPatch(i) && nearPatch(i)).length,
  elsewhere: keystones.filter((i) => !inPatch(i) && !nearPatch(i)).length,
  patchSize: L.filter((l) => l < -0.15).length,
  borderSize: fl.map((_, i) => i).filter((i) => !inPatch(i) && nearPatch(i)).length,
  keystonePaceVsMean: keystones.map((i) => +(fl[i].rate / meanRate).toFixed(3)),
  borderHealersMeanAbsDev: +(avg(keystones.filter((i) => !inPatch(i) && nearPatch(i)).map(dev))).toFixed(3),
  borderOthersMeanAbsDev: +(avg(fl.map((_, i) => i).filter((i) => !inPatch(i) && nearPatch(i) && !keystones.includes(i)).map(dev))).toFixed(3),
  allMeanAbsDev: +(avg(fl.map((_, i) => dev(i)))).toFixed(3),
}));
