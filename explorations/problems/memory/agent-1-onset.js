// agent-1: measure T(L, S), the round at which the longer memory starts to win and
// keeps winning, per notes.md. Windows (t/2, t] for t = 2^10 .. 2^MAXP, both roles.
//   node problems/memory/agent-1-onset.js [MAXP=21] [pairs like 12:8,10:6]
'use strict';
const { createPredictor } = require('./agent-1-oracle.js');
function windows(ka, kb, maxp) {
  // returns, for each t = 2^p, the matcher's wins in (t/2, t]
  const A = createPredictor(ka), B = createPredictor(kb);
  const out = []; let w = 0, next = 1 << 10, start = 0;
  for (let i = 1; i <= 1 << maxp; i++) {
    const x = A.predict(), y = 1 - B.predict();
    if (x === y) w++;
    A.observe(y); B.observe(x);
    if (i === next) { out.push({ t: i, rate: w / (i - start) }); w = 0; start = i; next *= 2; }
  }
  // first window is (0, 2^10]; later ones (t/2, t]
  return out;
}
function onset(L, S, maxp) {
  const asMatcher = windows(L, S, maxp), asMis = windows(S, L, maxp);
  const rows = asMatcher.map((r, i) => {
    const n = i === 0 ? r.t : r.t / 2;
    const rate = (r.rate + (1 - asMis[i].rate)) / 2;
    const se = 0.5 / Math.sqrt(2 * n);
    return { t: r.t, rate, z: (rate - 0.5) / se };
  });
  let T = null;
  for (let i = rows.length - 1; i >= 0; i--) { if (rows[i].z >= 3) T = rows[i].t; else break; }
  return { L, S, T, rows };
}
module.exports = { windows, onset };
if (require.main === module) {
  const maxp = +process.argv[2] || 21;
  const pairs = (process.argv[3] || '4:2,6:4,8:6,10:8,12:10,6:2,8:4,10:6,12:8').split(',').map((p) => p.split(':').map(Number));
  for (const [L, S] of pairs) {
    const r = onset(L, S, maxp);
    console.log(`L ${L} vs S ${S}: T = ${r.T === null ? 'not within 2^' + maxp : r.T + ' (2^' + Math.log2(r.T) + ')'}; rate by window: ${r.rows.map((x) => `2^${Math.log2(x.t)}:${(100 * x.rate).toFixed(1)}`).join(' ')}`);
  }
}
