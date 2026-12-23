// order.js (agent-1): a design-free measure of how hard a looped rhythm is to predict: the
// smallest memory m such that the last m steps always decide the next one (going round the
// circle). A memory of m or more can learn the rhythm perfectly; less can't, ever.
'use strict';
const E = require('./euclid.js');
const { necklaces } = require('./census.js');
function order(p) {
  const n = p.length, pp = p + p + p;
  for (let m = 0; m <= n; m++) {
    const next = new Map(); let ok = true;
    for (let i = 0; i < n && ok; i++) { const ctx = pp.slice(n + i - m, n + i), b = pp[n + i]; if (next.has(ctx) && next.get(ctx) !== b) ok = false; else next.set(ctx, b); }
    if (ok) return m;
  }
  return n;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
module.exports = { order, gcd };
if (require.main === module) {
  const nMax = +process.argv[2] || 16;
  let atMax = 0, atMin = 0, total = 0; const lines = [];
  for (let n = 5; n <= nMax; n++) for (let k = 2; k <= n - 2; k++) {
    const all = necklaces(n, k).map((p) => ({ p, m: order(p) }));
    if (all.length < 3) continue;
    const eu = all.find((x) => E.sameUpToRotation(x.p, E.euclid(k, n)));
    const ms = all.map((x) => x.m), max = Math.max(...ms), min = Math.min(...ms);
    const share = all.filter((x) => x.m < eu.m).length / all.length; // share of rhythms easier than Euclid
    total++; if (eu.m === max) atMax++; if (eu.m === min) atMin++;
    lines.push(`n ${String(n).padStart(2)} k ${String(k).padStart(2)} gcd ${gcd(n, k)}: Euclid ${eu.p} needs memory ${eu.m}; all ${all.length} rhythms need ${min} to ${max}; ${Math.round(100 * share)}% are easier`);
  }
  console.log(lines.join('\n'));
  console.log(`Euclid needs the MOST memory of its (n,k) in ${atMax} of ${total} cases, the LEAST in ${atMin}.`);
}
