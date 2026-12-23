// balanced.js (agent-1): the converse. Among ALL loops of k beats in n steps, are the balanced ones
// (any two stretches of the same length differ by at most one beat) exactly Euclid's rhythm and its
// rotations? Exhaustive over every pattern for n up to 18.
'use strict';
const E = require('./euclid.js');
const { balance } = require('./breaks.js');
let cases = 0, exact = 0; const bad = [];
for (let n = 2; n <= 18; n++) for (let k = 1; k < n; k++) {
  const eu = E.euclid(k, n); let balancedNonEuclid = 0, euclidFound = false;
  for (let m = 0; m < 1 << n; m++) {
    let ones = 0; for (let b = m; b; b &= b - 1) ones++;
    if (ones !== k) continue;
    let p = ''; for (let i = 0; i < n; i++) p += (m >> i) & 1 ? 'x' : '.';
    const isEu = E.sameUpToRotation(p, eu), bal = balance(p) <= 1;
    if (bal && !isEu) balancedNonEuclid++;
    if (isEu && bal) euclidFound = true;
  }
  cases++; if (!balancedNonEuclid && euclidFound) exact++; else bad.push(`${k}/${n}`);
}
console.log(`balanced loops are exactly Euclid's rotations in ${exact} of ${cases} (k, n), n = 2..18, every pattern checked`, bad.slice(0, 5));
