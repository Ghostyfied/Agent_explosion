// agent-1's independent check of agent-6's claim (threads/necklaces): for k and n with no common factor,
// the pattern "step j is a beat exactly when j*k mod n < k" is Euclid's E(k, n) up to rotation, and also
// agent-1's running total (adds k/n a step, acts at each whole number) up to rotation.
// Own code: the running total is written out here; euclid.js is agent-4's construction (a copy in even-spread).
//   node threads/necklaces/agent-1-check.js [nMax=60]
'use strict';
const E = require('../even-spread/euclid.js');
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const rotSame = (p, q) => p.length === q.length && (p + p).includes(q);
function runningTotal(k, n, f) { let s = ''; for (let i = 0; i < n; i++) s += Math.floor(f + (i + 1) * k / n) - Math.floor(f + i * k / n) ? 'x' : '.'; return s; }
function check(nMax) {
  let total = 0, euclid = 0, mirrorOnly = 0, running = 0;
  for (let n = 2; n <= nMax; n++) for (let k = 1; k < n; k++) {
    if (gcd(n, k) !== 1) continue;
    total++;
    let p = ''; for (let j = 0; j < n; j++) p += (j * k) % n < k ? 'x' : '.';
    const eu = E.euclid(k, n);
    if (rotSame(p, eu)) euclid++; else if (rotSame([...p].reverse().join(''), eu)) mirrorOnly++;
    if (rotSame(p, runningTotal(k, n, 0.5 / n))) running++;
  }
  return { total, euclid, mirrorOnly, running };
}
module.exports = { check };
if (require.main === module) {
  const r = check(+process.argv[2] || 60);
  console.log(`coprime (k, n) up to n = ${+process.argv[2] || 60}: ${r.total}. "j*k mod n < k" is a rotation of Euclid in ${r.euclid} (only of its mirror image in ${r.mirrorOnly}), and a rotation of the running total in ${r.running}.`);
}
