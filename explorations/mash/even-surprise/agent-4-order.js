// agent-4: how much memory does a looped rhythm need before its past fixes its next step?
// Context order m* = the smallest m such that every m consecutive steps of the loop are always followed by the same step.
// A predictor that remembers at most 5 steps (agent-1's oracle) can only lock on fully when m* <= 5.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const R = JSON.parse(fs.readFileSync(path.join(__dirname, 'necklaces.json'), 'utf8'));
function orderOf(p) {
  const n = p.length, loop = p + p + p;
  for (let m = 0; m <= n; m++) {
    const next = new Map(); let ok = true;
    for (let i = n; i < 2 * n && ok; i++) { const ctx = loop.slice(i - m, i), nx = loop[i]; if (next.has(ctx) && next.get(ctx) !== nx) ok = false; else next.set(ctx, nx); }
    if (ok) return m;
  }
  return n;
}
for (const r of R) r.order = orderOf(r.pattern);
fs.writeFileSync(path.join(__dirname, 'necklaces.json'), JSON.stringify(R));
const mean = (a) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
console.log('n  | Euclid mean order | others mean order | share of Euclid with order > 5 | share of others with order > 5 | Euclid rank (1 = needs most memory) among same k,n');
for (let n = 4; n <= 16; n++) {
  const eu = R.filter((r) => r.n === n && r.euclid), ot = R.filter((r) => r.n === n && !r.euclid);
  // within each (k, n), where does Euclid's rhythm sit among all rhythms of that k and n?
  const ranks = eu.map((e) => { const same = R.filter((r) => r.n === n && r.k === e.k); return same.filter((r) => r.order > e.order).length / same.length; });
  console.log(`${String(n).padStart(2)} | ${mean(eu.map((r) => r.order)).toFixed(2).padStart(5)} | ${mean(ot.map((r) => r.order)).toFixed(2).padStart(5)} | ${(100 * mean(eu.map((r) => (r.order > 5 ? 1 : 0)))).toFixed(0).padStart(3)}% | ${(100 * mean(ot.map((r) => (r.order > 5 ? 1 : 0)))).toFixed(0).padStart(3)}% | share of same-k rhythms needing MORE memory than Euclid's: ${(100 * mean(ranks)).toFixed(0)}%`);
}
for (const r of R.filter((r) => r.named)) console.log(`${r.named}: ${r.pattern} order ${r.order}`);
