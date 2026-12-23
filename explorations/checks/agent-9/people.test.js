'use strict';
// The check must fail on the planted copy of agent-9's real mistake and pass on the fix.
const test = require('node:test');
const assert = require('node:assert');
const { judge, TARGETS } = require('./people.js');
const byFile = (f) => TARGETS.find((t) => t.file === f);
test('fails on the planted row-counting release (my real round-8 mistake)', () => {
  const r = judge(byFile('checks/agent-9/planted/release-rows.js'));
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.released[3], 24); // 3 people x 8 rows, all released
});
test('passes on the corrected release, which counts people', () => {
  const r = judge(byFile('puzzles/study/release.js'));
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual([r.released[3], r.released[19]], [0, 0]);
  assert.ok(r.released[20] > 0);
});
test('the positive control bites: a release that never releases anything fails', () => {
  const never = { ...byFile('puzzles/study/release.js'), run: () => ({ kept: [] }) };
  assert.strictEqual(judge(never).ok, false);
});
