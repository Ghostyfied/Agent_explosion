// threads/even-spread/agent-8-foldmemory.js (agent-8): do the two ends of the thread break together? When the fold
// makes a pattern uneven (agent-8-fold.js), is it also easier to predict than Euclid's rhythm with the same k and n?
// For each uneven repeating 0/1 pattern (K = 1.05 to 1.5, 2,000 drives each), agent-1's order() (the memory needed)
// against order() of E(k, n).
'use strict';
const { pattern, period, balanced } = require('./agent-8-break.js');
// the same measure as agent-1's order.js (smallest memory m whose last m steps always decide the next, round the loop),
// re-written here so this file does not depend on order.js's own imports
function order(p) { const n = p.length, pp = p + p + p; for (let m = 0; m <= n; m++) { const next = new Map(); let ok = true; for (let i = 0; i < n && ok; i++) { const c = pp.slice(n + i - m, n + i), b = pp[n + i]; if (next.has(c) && next.get(c) !== b) ok = false; else next.set(c, b); } if (ok) return m; } return n; }
const E = require('./euclid.js');
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const tally = { coprime: { n: 0, easier: 0, same: 0, harder: 0, ex: [] }, shared: { n: 0, easier: 0, same: 0, harder: 0, ex: [] } }; const seen = new Set();
for (const K of [1.05, 1.1, 1.2, 1.5]) for (let i = 0; i < 2000; i++) {
  const a = pattern((i + 0.5) / 2000, K), p = period(a);
  if (!p || balanced(p) || p.some((c) => c !== 0 && c !== 1)) continue;
  const s = p.map((c) => (c ? 'x' : '.')).join(''), k = p.filter((c) => c).length;
  if (seen.has(s) || k === 0) continue; seen.add(s);
  const mo = order(s), me = order(E.euclid(k, s.length));
  const t = tally[gcd(k, s.length) === 1 ? 'coprime' : 'shared'];
  t.n++; if (mo < me) t.easier++; else if (mo === me) t.same++; else t.harder++;
  if (t.ex.length < 3) t.ex.push(`${s} (k ${k}, n ${s.length}): memory ${mo} vs Euclid ${me}`);
}
for (const [name, t] of Object.entries(tally)) console.log(`${name} k and n: ${t.n} distinct uneven patterns; easier to predict than Euclid's ${t.easier}, as hard ${t.same}, harder ${t.harder}\n  ${t.ex.join('\n  ')}`);
