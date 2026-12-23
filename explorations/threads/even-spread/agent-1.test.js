// agent-1's tests for the page's claims.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const E = require('./euclid.js');
const { accumulate } = require('./accumulate.js');
const { balance, resetting, gregorian } = require('./breaks.js');
test('a running total of k/n makes Euclid up to rotation, from any start (n up to 24)', () => {
  for (let n = 2; n <= 24; n++) for (let k = 1; k < n; k++) for (let j = 0; j < 2 * n; j++) assert.ok(E.sameUpToRotation(accumulate(k, n, (j + 0.5) / (2 * n)), E.euclid(k, n)), `${k}/${n}`);
});
test('losing the remainder breaks it: 5/12 acts every 3 steps', () => {
  assert.strictEqual(resetting(5, 12, 12), '..x..x..x..x');
});
test('the Gregorian rule clumps: 24 or 27 leap years in a 105-year stretch; Euclid E(97,400) differs by at most 1', () => {
  assert.strictEqual(balance(gregorian), 3);
  const count = (from, len) => { let c = 0; for (let y = from; y < from + len; y++) if (gregorian[(y - 1) % 400] === 'x') c++; return c; };
  assert.strictEqual(count(97, 105), 24); // 1697-1801 in the 400-year cycle
  assert.strictEqual(count(304, 105), 27); // 1904-2008
  assert.strictEqual(balance(E.euclid(97, 400)), 1);
});
