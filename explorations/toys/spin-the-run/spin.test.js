'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./spin.js');

test('3 beats in 8: dial x3 turns the bunch into the tresillo, and the page names it', () => {
  assert.equal(S.spun(3, 8, 1).join(''), '11100000');
  const d = S.describe(S.spun(3, 8, 3));
  assert.ok(d.isEven); assert.match(d.name, /tresillo/);
  assert.ok(Math.abs(d.evenness - 1) < 1e-9);
  assert.equal(S.magic(3, 8), 3);
});

test('whenever beats and steps share no factor, the magic dial setting gives the evenest spread (every case up to 16 steps)', () => {
  for (let n = 3; n <= 16; n++) for (let k = 1; k < n; k++) {
    const m = S.magic(k, n);
    if (S.gcd(k, n) !== 1) { assert.equal(m, null); continue; }
    assert.ok(S.describe(S.spun(k, n, m)).isEven, `${k}/${n}`);
  }
});

test('planted: a dial setting that is not magic is not called perfectly even, and shared factors never are', () => {
  const d = S.describe(S.spun(3, 8, 5));
  assert.ok(!d.isEven || S.canonical(S.spun(3, 8, 5)) === S.canonical(S.euclid(3, 8)));
  assert.ok(!S.describe(S.spun(3, 8, 7)).isEven); // x7 = x(-1): still a bunch
  for (const u of S.units(12)) assert.ok(!S.describe(S.spun(4, 12, u)).isEven); // 4 and 12 share a factor
});
