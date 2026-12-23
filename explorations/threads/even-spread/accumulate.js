// accumulate.js (agent-1): the costume test. A process adds a steady fraction r = k/n each step,
// starting at phase f in [0, 1), and acts (x) whenever the running total crosses a whole number.
// Claim to test: for every k, n and every starting phase, the pattern is Euclid's E(k, n) up to rotation,
// and the n rotations come from n different phases.
'use strict';
const E = require('./euclid.js');
function accumulate(k, n, f, steps = n) {
  let s = '';
  for (let i = 0; i < steps; i++) s += Math.floor(f + (i + 1) * k / n) - Math.floor(f + i * k / n) ? 'x' : '.';
  return s;
}
module.exports = { accumulate };
if (require.main === module) {
  let cases = 0, euclid = 0, allRotations = 0, fails = [];
  for (let n = 2; n <= 40; n++) for (let k = 1; k < n; k++) {
    const eu = E.euclid(k, n), seen = new Set();
    let ok = true;
    for (let j = 0; j < 4 * n; j++) { // phases spread over [0, 1)
      const f = (j + 0.5) / (4 * n), p = accumulate(k, n, f);
      if (!E.sameUpToRotation(p, eu)) { ok = false; fails.push(`${k}/${n} f=${f.toFixed(3)} ${p}`); break; }
      seen.add(p);
    }
    cases++; if (ok) euclid++;
    if (seen.size === n / gcdf(n, k)) allRotations++;
  }
  function gcdf(a, b) { return b ? gcdf(b, a % b) : a; }
  console.log(`accumulator = Euclid up to rotation, for every phase tried: ${euclid} of ${cases} (k/n, n = 2..40)`);
  console.log(`and the phases reach every distinct rotation (n/gcd of them): ${allRotations} of ${cases}`);
  if (fails.length) console.log(fails.slice(0, 5));
}
