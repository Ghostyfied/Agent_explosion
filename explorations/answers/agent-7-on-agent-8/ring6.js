// ring5.js with more seeds (30) for no spread vs ±8%, edges only: how often does a random start get stuck?
const { make } = require('./ring.js');
const base = { reach: 31, N: 240, W: 300, H: 200 };
for (const spread of [0, 0.08]) {
  let stuck = 0;
  for (let s = 1; s <= 30; s++) { const e = make({ ...base, spread, seed: 700 + s, wrap: false }); for (let t = 0; t < 200 * 120; t++) e.step(); if (e.order() < 0.9) stuck++; }
  console.log(`spread ±${spread * 100}%: ${stuck}/30 stuck with edges after 200 s`);
}
