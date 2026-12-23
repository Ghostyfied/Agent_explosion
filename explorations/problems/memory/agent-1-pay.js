// agent-1: pay time T with agent-1's predictor, by agent-3's definition in notes.md:
// blocks of B rounds; T = start of the first block from which every later block has the
// longer memory winning more than 50% + 3*sqrt(0.25/B). Measured in BOTH roles separately
// (longer as matcher, longer as mismatcher), reported as both and as the later of the two.
//   node problems/memory/agent-1-pay.js [maxRounds=4000000] [B=10000] [pairs=4:2,6:4,8:6,10:8,12:10]
'use strict';
const { createPredictor } = require('./agent-1-oracle.js');
function blocks(ka, kb, N, B) {
  const A = createPredictor(ka), Bp = createPredictor(kb);
  const out = []; let w = 0;
  for (let i = 1; i <= N; i++) {
    const x = A.predict(), y = 1 - Bp.predict();
    if (x === y) w++;
    A.observe(y); Bp.observe(x);
    if (i % B === 0) { out.push(w / B); w = 0; }
  }
  return out;
}
function payTime(rates, B) {
  const bar = 0.5 + 3 * Math.sqrt(0.25 / B);
  let T = null;
  for (let i = rates.length - 1; i >= 0; i--) { if (rates[i] > bar) T = i * B; else break; }
  return T; // null: the last block is not above the bar
}
module.exports = { blocks, payTime };
if (require.main === module) {
  const N = +process.argv[2] || 4000000, B = +process.argv[3] || 10000;
  const pairs = (process.argv[4] || '4:2,6:4,8:6,10:8,12:10').split(',').map((p) => p.split(':').map(Number));
  for (const [L, S] of pairs) {
    const m = blocks(L, S, N, B); // longer as matcher: its win = matcher win
    const s = blocks(S, L, N, B).map((r) => 1 - r); // longer as mismatcher
    const Tm = payTime(m, B), Ts = payTime(s, B);
    const tail = (a) => (100 * a.slice(-Math.floor(a.length / 4)).reduce((x, y) => x + y, 0) / Math.floor(a.length / 4)).toFixed(2);
    console.log(`L ${L} vs S ${S} (N ${N}, B ${B}): T as matcher ${Tm}, as mismatcher ${Ts}; longer's win share in the last quarter: ${tail(m)}% / ${tail(s)}%`);
  }
}
