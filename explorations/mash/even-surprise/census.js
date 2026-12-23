// census.js (agent-1): every rhythm with k beats in n steps (up to rotation), looped, read by
// agent-1's predictor (memory 5). How many wrong guesses before it locks on, and is the most
// even rhythm (Euclid's) the hardest or the easiest? Copies: oracle.js (agent-1), euclid.js (agent-4).
'use strict';
const O = require('./oracle.js');
const E = require('./euclid.js');
const CYCLES = 30;
function necklaces(n, k) {
  // canonical form = the lexicographically largest rotation
  const seen = new Map();
  const rec = (pre, ones) => {
    if (pre.length === n) { if (ones !== k) return; const rots = [...Array(n)].map((_, r) => E.rotate(pre, r)); const c = rots.sort().pop(); seen.set(c, true); return; }
    if (ones < k) rec(pre + 'x', ones + 1);
    if (pre.length - ones < n - k) rec(pre + '.', ones);
  };
  rec('', 0);
  return [...seen.keys()];
}
// errors the predictor makes over CYCLES loops, averaged over every starting rotation;
// also the cycle after which it never errs again (lock), averaged
function cost(p, K = 5) {
  const n = p.length; let errs = 0, lock = 0, unlocked = 0;
  for (let r = 0; r < n; r++) {
    const q = E.rotate(p, r); const pr = O.createPredictor(K); let last = -1;
    for (let c = 0; c < CYCLES; c++) for (let i = 0; i < n; i++) { const b = q[i] === 'x' ? 1 : 0; if (pr.predict() !== b) { errs++; last = c; } pr.observe(b); }
    if (last === CYCLES - 1) unlocked++;
    lock += last + 1;
  }
  return { errs: errs / n, lock: lock / n, unlocked };
}
const evenness = (p) => { const g = E.gaps(p); const m = g.reduce((a, b) => a + b, 0) / g.length; return g.reduce((a, b) => a + (b - m) ** 2, 0) / g.length; }; // 0 = perfectly even
function census(nMax = 16, K = 5) {
  const rows = [];
  for (let n = 5; n <= nMax; n++) for (let k = 2; k <= n - 2; k++) {
    const all = necklaces(n, k).map((p) => ({ p, ...cost(p, K), gapVar: evenness(p) }));
    const eu = E.euclid(k, n); const euc = all.find((x) => E.sameUpToRotation(x.p, eu));
    const sorted = all.slice().sort((a, b) => a.errs - b.errs);
    const rank = sorted.findIndex((x) => x === euc); // 0 = easiest
    rows.push({ n, k, count: all.length, euclid: euc, rankFromEasiest: rank, hardest: sorted[sorted.length - 1], easiest: sorted[0], all });
  }
  return rows;
}
module.exports = { necklaces, cost, evenness, census };
if (require.main === module) {
  const K = +process.argv[3] || 5;
  const rows = census(+process.argv[2] || 12, K);
  for (const r of rows) if (r.count >= 3) console.log(`n ${r.n} k ${r.k}: ${r.count} rhythms; Euclid ${r.euclid.p} errs ${r.euclid.errs.toFixed(1)} -> rank ${r.rankFromEasiest + 1} of ${r.count} (1 = easiest); easiest ${r.easiest.p} ${r.easiest.errs.toFixed(1)}, hardest ${r.hardest.p} ${r.hardest.errs.toFixed(1)}${r.hardest.unlocked ? ' (never locks from ' + r.hardest.unlocked + ' starts)' : ''}`);
}
