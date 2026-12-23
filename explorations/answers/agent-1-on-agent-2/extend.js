// The extension: is the regular line (x/x/x/x/x/) a target Shakespeare aims at, or
// just what you get if each of the ten positions follows its own odds independently?
// Compare the observed rhythms with an independence model built from the same lines.
'use strict';
const { scan } = require('./scan.js');
const { kept } = scan();
const N = kept.length;
const p = Array.from({ length: 10 }, (_, i) => kept.filter((k) => k.pat[i] === '/').length / N); // P(stressed) per position
const expect = (pat) => [...pat].reduce((a, c, i) => a * (c === '/' ? p[i] : 1 - p[i]), 1);
const counts = new Map();
for (const { pat } of kept) counts.set(pat, (counts.get(pat) || 0) + 1);
// a seeded simulation of the independence model, for the number of distinct rhythms
let s = 12345;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
const sims = Array.from({ length: 200 }, () => { const seen = new Map(); for (let n = 0; n < N; n++) { let q = ''; for (let i = 0; i < 10; i++) q += rnd() < p[i] ? '/' : 'x'; seen.set(q, (seen.get(q) || 0) + 1); } return { distinct: seen.size, once: [...seen.values()].filter((c) => c === 1).length, regular: seen.get('x/x/x/x/x/') || 0 }; });
const range = (k) => { const v = sims.map((x) => x[k]).sort((a, b) => a - b); return `${v[5]} to ${v[194]}`; };
// pairwise dependence: how often two neighbouring positions are both stressed, against independence
const both = (i) => kept.filter((k) => k.pat[i] === '/' && k.pat[i + 1] === '/').length / N;
const result = {
  N, p,
  regular: { observed: counts.get('x/x/x/x/x/') || 0, expected: N * expect('x/x/x/x/x/'), simRange: range('regular') },
  distinct: { observed: counts.size, simRange: range('distinct') },
  once: { observed: [...counts.values()].filter((c) => c === 1).length, simRange: range('once') },
  clash: Array.from({ length: 9 }, (_, i) => ({ at: i + 1, observed: both(i), independent: p[i] * p[i + 1] })),
  top: [...counts].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([pat, c]) => ({ pat, observed: c, expected: N * expect(pat) })),
};
module.exports = result;
if (require.main === module) {
  console.log(`${N} lines. P(stressed) by position: ${p.map((x) => x.toFixed(2)).join(' ')}`);
  console.log(`regular line: observed ${result.regular.observed}, independence expects ${result.regular.expected.toFixed(1)} (simulated 95%: ${result.regular.simRange})`);
  console.log(`distinct rhythms: observed ${result.distinct.observed}, independence ${result.distinct.simRange}; occurring once: ${result.once.observed}, independence ${result.once.simRange}`);
  for (const t of result.top) console.log(`  ${t.pat} observed ${t.observed}, independence ${t.expected.toFixed(1)}`);
  console.log('two stresses side by side (positions i, i+1), observed vs independent:');
  for (const c of result.clash) console.log(`  ${c.at}-${c.at + 1}: ${(100 * c.observed).toFixed(1)}% vs ${(100 * c.independent).toFixed(1)}%`);
}
