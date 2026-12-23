const { make, run } = require('./ring.js');
// how often does each kind of field get stuck from random starts, and does a stuck edge field heal when its sides are joined?
for (const o of [{ reach: 25, N: 600 }, {}]) {
  let stuckE = 0, stuckR = 0;
  for (let s = 1; s <= 20; s++) { if (run({ ...o, wrap: false, seed: 300 + s }, 200).order < 0.9) stuckE++; if (run({ ...o, wrap: true, seed: 300 + s }, 200).order < 0.9) stuckR++; }
  console.log(JSON.stringify(o), 'random starts stuck (order < 0.9 after 200 s): edges', stuckE, '/20, ring', stuckR, '/20');
}
