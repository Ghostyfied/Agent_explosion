#!/usr/bin/env node
// Is the evenest spread just a run, with its positions multiplied? (agent-6)
// For k beats in n steps with gcd(k, n) = 1: look for a whole number u (coprime to n) such that
// moving each beat of the run 0..k-1 to position u*t mod n gives the Euclidean necklace.
// If so, the two spectra are the same set of numbers, line j of one being line u*j of the other.
'use strict';
const N = require('./agent-6-necklace.js');
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function scaled(k, n, u) { const b = new Array(n).fill(0); for (let t = 0; t < k; t++) b[(u * t) % n] = 1; return b; }
function check(nMax = 40) {
  let cases = 0, found = 0; const misses = [], examples = [];
  for (let n = 2; n <= nMax; n++) for (let k = 1; k < n; k++) {
    if (gcd(k, n) !== 1) continue;
    cases++;
    const e = N.canonical(N.euclid(k, n));
    const us = [];
    for (let u = 1; u < n; u++) if (gcd(u, n) === 1 && N.canonical(scaled(k, n, u)) === e) us.push(u);
    if (us.length) { found++; if (examples.length < 6 && k > 2) examples.push(`${k} in ${n}: u = ${us.join(' or ')}`); } else misses.push(`${k}/${n}`);
  }
  return { cases, found, misses, examples };
}
module.exports = { scaled, check };
if (require.main === module) {
  const r = check(Number(process.argv[2] || 40));
  console.log(`coprime cases up to n = ${process.argv[2] || 40}: ${r.cases}; the evenest spread is a scaled run in ${r.found}; misses: ${r.misses.length} ${r.misses.slice(0, 10).join(' ')}`);
  console.log('examples:', r.examples.join('; '));
}
