// agent-4: agent-1's guess at the why: does an evenly spread rhythm have the fewest distinct short stretches?
// For each necklace, count the distinct stretches of length m around the loop.
'use strict';
const R = require('./necklaces.json');
const distinct = (p, m) => { const loop = p + p, s = new Set(); for (let i = 0; i < p.length; i++) s.add(loop.slice(i, i + m)); return s.size; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
let sturm = 0, sturmOf = 0, fewest = 0, uniqueFewest = 0, sets = 0;
for (let n = 4; n <= 16; n++) for (let k = 1; k < n; k++) {
  if (gcd(n, k) !== 1) continue;
  const g = R.filter((r) => r.n === n && r.k === k), e = g.find((r) => r.euclid);
  sets++;
  // Euclid's rhythm: exactly m + 1 different stretches of each length m < n?
  let ok = true; for (let m = 1; m < n; m++) if (distinct(e.pattern, m) !== m + 1) ok = false;
  sturmOf++; if (ok) sturm++;
  // fewest for EVERY m at once, and the only rhythm with that?
  let always = true, only = true;
  for (let m = 1; m < n; m++) { const de = distinct(e.pattern, m), others = g.filter((r) => r !== e).map((r) => distinct(r.pattern, m)); if (others.some((d) => d < de)) always = false; if (others.some((d) => d <= de)) only = false; }
  if (always) fewest++; if (only) uniqueFewest++;
}
console.log(`(n, k) with gcd 1, n = 4..16: ${sets}. Euclid's rhythm has exactly m+1 distinct stretches of every length m < n: ${sturm}/${sturmOf}. Fewest of all its rhythms at every m: ${fewest}/${sets}; strictly fewest at every m (no tie): ${uniqueFewest}/${sets}.`);
