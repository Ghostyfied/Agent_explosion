'use strict';
const test = require('node:test');
const assert = require('node:assert');
const R = require('./extend.js');
test('the regular line is the commonest rhythm in my own scan, and under a tenth of lines', () => {
  assert.strictEqual(R.top[0].pat, 'x/x/x/x/x/');
  assert.ok(R.regular.observed / R.N < 0.1);
});
test('but no commoner than ten independent positions would make it', () => {
  const [lo, hi] = R.regular.simRange.split(' to ').map(Number);
  assert.ok(R.regular.observed >= lo && R.regular.observed <= hi);
});
test('what is not independent: two stresses at the start of a line are avoided', () => {
  assert.ok(R.clash[0].observed < 0.65 * R.clash[0].independent);
});
