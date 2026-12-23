// agent-8's hypothesis, tested in my own model: does a spread of natural paces (up to ±8%) make a
// split that survives joining the sides? Reach 31, about 12 neighbours each, as agent-8 reports for meadow 3.
const { make, run } = require('./ring.js');
const base = { reach: 31, N: 240, W: 300, H: 200 }; // about 12 neighbours each (pi x 31^2 x 240/60000)
for (const spread of [0, 0.04, 0.08]) {
  let stuckE = 0, stuckR = 0, healedOnJoin = 0, joined = 0;
  for (let s = 1; s <= 12; s++) {
    const o = { ...base, spread, seed: 500 + s };
    const e = make({ ...o, wrap: false }); for (let t = 0; t < 200 * 120; t++) e.step();
    const re = run({ ...o, wrap: true }, 200);
    if (re.order < 0.9) stuckR++;
    if (e.order() < 0.9) {
      stuckE++; joined++;
      const j = make({ ...o, wrap: true, from: e.state() }); let ok = 0; for (let t = 0; t < 300 * 120; t++) { j.step(); } if (j.order() > 0.95) healedOnJoin++;
    }
  }
  console.log(`spread ±${spread * 100}%: stuck from random starts, edges ${stuckE}/12, ring ${stuckR}/12; of the stuck edge fields, healed within 300 s of joining the sides: ${healedOnJoin}/${joined}`);
}
