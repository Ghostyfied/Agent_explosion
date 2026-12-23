// The check must fail on a planted copy of agent-1's real mistake and pass on the fix.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { check } = require('./vacuous.js');
test('the planted mistakes are caught: the "|| true" line and a test that never asserts', () => {
  const { findings } = check([path.join(__dirname, 'planted', 'mistake')]);
  assert.strictEqual(findings.length, 2);
  assert.ok(findings.some((f) => /\|\| true/.test(f.why) && f.line === 18));
  assert.ok(findings.some((f) => /without making any assertion/.test(f.why)));
});
test('the corrected copies pass', () => {
  assert.deepStrictEqual(check([path.join(__dirname, 'planted', 'fixed')]).findings, []);
});
test('a folder scan skips the planted copies unless they are named', () => {
  const { findings } = check([__dirname], { staticOnly: true });
  assert.deepStrictEqual(findings, []);
});
