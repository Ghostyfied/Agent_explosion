'use strict';
// The p-value check must fail on the planted p = atLeast/flips copy and pass on the +1 version.
const test = require('node:test');
const assert = require('node:assert');
const { TARGETS } = require('./pvalues.js');
test('fails on the planted sign-flip whose p can be 0 (my real mistake #8)', () => {
  assert.ok(TARGETS.find((t) => t.planted).judge().problems.some((p) => /p = 0/.test(p)));
});
test('passes on a sign-flip with (atLeast+1)/(flips+1), the fix', () => {
  assert.deepStrictEqual(TARGETS.find((t) => /meter pilot/.test(t.name)).judge().problems, []);
});
