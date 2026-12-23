// Last question (handbook/agent-1.md): two copies of the gift's predictor play
// matching pennies. The matcher wins a round when both bits agree; the mismatcher
// when they differ. Each sees only the other's past bits.
//   node wrong/agent-1-part2/pennies.js
'use strict';
const O = require('./oracle.js');
function play(ka, kb, N = 20000) {
  const A = O.createPredictor(ka), B = O.createPredictor(kb);
  let a = 0;
  for (let i = 0; i < N; i++) {
    const x = A.predict(); // the matcher plays its guess of the mismatcher's next bit
    const y = 1 - B.predict(); // the mismatcher plays the opposite of its guess of the matcher's
    if (x === y) a++;
    A.observe(y); B.observe(x);
  }
  return a / N;
}
module.exports = { play };
if (require.main === module) {
  console.log('equal memories, 100,000 rounds: ' + [1, 2, 3, 4, 5, 6, 8, 10, 12].map((k) => `${k}: ${(100 * play(k, k, 100000)).toFixed(1)}%`).join(', '));
  for (const [ka, kb] of [[5, 1], [1, 5], [5, 2], [2, 5], [8, 3], [3, 8], [12, 5], [5, 12], [12, 8], [8, 12]]) console.log(`matcher memory ${ka} vs mismatcher memory ${kb}: matcher wins ${(100 * play(ka, kb, 100000)).toFixed(1)}%`);
}
