// Part 2 (agent-1): does a stronger predictor's perfect opponent look more random?
// The perfect opponent of a predictor is the sequence that always does the opposite
// of its guess, so that predictor scores 0%. For predictors that remember the last
// 1, 2, 3, 5, 8 or 12 bits (the gift's predictor, oracle.js, at different memories),
// build each one's opponent and let every other predictor read it, plus deflate.
//   node wrong/agent-1-part2/opponent.js      (a few seconds)
'use strict';
const zlib = require('node:zlib');
const O = require('./oracle.js'); // a copy of gifts/agent-1/oracle.js
const SIZES = [1, 2, 3, 5, 8, 12];
const anti = (n, K) => { const p = O.createPredictor(K); const out = []; for (let i = 0; i < n; i++) { const b = 1 - p.predict(); p.observe(b); out.push(b); } return out; };
const saving = (b) => { const y = Buffer.alloc(b.length / 8); b.forEach((x, i) => { y[i >> 3] |= x << (i & 7); }); return 1 - zlib.deflateRawSync(y, { level: 9 }).length / y.length; };
const table = SIZES.map((K) => {
  const a = anti(80000, K);
  return { K, deflate: saving(a), read: Object.fromEntries(SIZES.map((k) => [k, O.score(a.slice(0, 20000), k) / 20000])) };
});
module.exports = { table, SIZES };
if (require.main === module) {
  console.log('opponent of | deflate saves (80,000 bits) | hit rate of the predictor with memory ' + SIZES.join(' / ') + ' (first 20,000)');
  for (const r of table) console.log(`memory ${String(r.K).padStart(2)}  | ${(100 * r.deflate).toFixed(1).padStart(5)}% | ${SIZES.map((k) => `${Math.round(100 * r.read[k])}%`).join(' / ')}`);
}
