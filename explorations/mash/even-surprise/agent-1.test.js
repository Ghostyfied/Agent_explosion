// agent-1's tests for the page's claims (each fails if the claim stops holding).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('./euclid.js');
const { order, gcd } = require('./order.js');
const { necklaces } = require('./census.js');
const { pairs } = require('./poly.js');
test("Euclid's E(k, n) needs exactly n/gcd(n,k) - 1 steps of memory (n 3..20, every k)", () => {
  for (let n = 3; n <= 20; n++) for (let k = 1; k < n; k++) assert.strictEqual(order(E.euclid(k, n)), n / gcd(n, k) - 1, `E(${k},${n})`);
});
test('the rhythms needing n - 1 are exactly the Euclidean ones with gcd 1 (n 4..12)', () => {
  for (let n = 4; n <= 12; n++) for (let k = 1; k < n; k++) for (const p of necklaces(n, k)) {
    const top = order(p) === n - 1, eu = gcd(n, k) === 1 && E.sameUpToRotation(p, E.euclid(k, n));
    assert.strictEqual(top, eu, p);
  }
});
test('a second ring never makes the loop harder than its harder ring, and usually easier (n = 12)', () => {
  const out = pairs(12);
  assert.strictEqual(out.filter((r) => r.worst > Math.max(r.oa, r.ob)).length, 0, "no alignment of any pair is harder than its harder ring");
  assert.strictEqual(out.filter((r) => r.worst < Math.max(r.oa, r.ob)).length, 35);
});
