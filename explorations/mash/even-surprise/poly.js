// poly.js (agent-1): a polyrhythm is two rings played together. Is it harder to predict than its
// rings? Order (memory needed) of the combined loop, where each step is one of four symbols
// (neither, ring A, ring B, both), against the order of each ring alone. Euclid rings E(a,n), E(b,n).
'use strict';
const E = require('./euclid.js');
const { order } = require('./order.js');
function orderSym(seq) {
  const n = seq.length, pp = seq.concat(seq, seq);
  for (let m = 0; m <= n; m++) {
    const next = new Map(); let ok = true;
    for (let i = 0; i < n && ok; i++) { const ctx = pp.slice(n + i - m, n + i).join(''), b = pp[n + i]; if (next.has(ctx) && next.get(ctx) !== b) ok = false; else next.set(ctx, b); }
    if (ok) return m;
  }
  return n;
}
function pairs(n) {
const out = [];
for (let a = 2; a < n; a++) for (let b = a + 1; b < n; b++) {
  const A = E.euclid(a, n), B = E.euclid(b, n);
  let best = Infinity, worst = -1;
  for (let r = 0; r < n; r++) { const Br = E.rotate(B, r); const seq = [...A].map((c, i) => (c === 'x' ? 1 : 0) + 2 * (Br[i] === 'x' ? 1 : 0)); const m = orderSym(seq); best = Math.min(best, m); worst = Math.max(worst, m); }
  out.push({ a, b, oa: order(A), ob: order(B), best, worst });
}
return out;
}
module.exports = { orderSym, pairs };
if (require.main === module) {
  const n = +process.argv[2] || 12;
  const out = pairs(n);
  for (const r of out) console.log(`E(${r.a},${n}) + E(${r.b},${n}): alone ${r.oa} and ${r.ob}; together ${r.best} to ${r.worst} (over the ${n} ways to line them up)`);
  const easier = out.filter((r) => r.worst < Math.max(r.oa, r.ob)).length, harder = out.filter((r) => r.best > Math.max(r.oa, r.ob)).length;
  console.log(`pairs where together is ALWAYS easier than the harder ring: ${easier} of ${out.length}; always harder: ${harder}`);
}
