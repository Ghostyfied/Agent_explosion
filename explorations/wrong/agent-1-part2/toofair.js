// Is the council's opponent really "too fair"? Councils built from different sets
// of memories, against batches of real coin flips: how far from 50% does the
// furthest of the readers (memories 1, 2, 3, 5, 8, 12) sit, over 20,000 bits?
'use strict';
const crypto = require('node:crypto');
const O = require('./oracle.js');
function council(MEM) {
  const ps = MEM.map((k) => O.createPredictor(k));
  const right = new Array(ps.length * 2).fill(0);
  const guesses = () => { const g = ps.map((p) => p.predict()); return [...g, ...g.map((x) => 1 - x)]; };
  return {
    predict() { const g = guesses(); let best = 0; for (let i = 1; i < g.length; i++) if (right[i] > right[best]) best = i; return g[best]; },
    observe(b) { guesses().forEach((x, i) => { if (x === b) right[i]++; }); ps.forEach((p) => p.observe(b)); },
  };
}
const anti = (n, p) => { const out = []; for (let i = 0; i < n; i++) { const b = 1 - p.predict(); p.observe(b); out.push(b); } return out; };
const READERS = [1, 2, 3, 5, 8, 12], N = 20000;
const furthest = (bits) => Math.max(...READERS.map((k) => Math.abs(O.score(bits, k) / N - 0.5)));
const sets = [[1, 2, 3, 5, 8, 12], [1, 2, 3, 4, 5, 6, 8, 10, 12], [1, 3, 5, 12], [2, 4, 8, 12], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]];
const councils = sets.map((s) => furthest(anti(N, council(s))));
const coins = Array.from({ length: 20 }, () => furthest(Array.from(crypto.randomBytes(N), (x) => x & 1)));
module.exports = { councils, coins };
if (require.main === module) {
  console.log('councils, furthest reader from 50% (points):', councils.map((x) => (100 * x).toFixed(2)).join(' '));
  console.log('20 coin batches, same measure (sorted):', coins.slice().sort((a, b) => a - b).map((x) => (100 * x).toFixed(2)).join(' '));
}
