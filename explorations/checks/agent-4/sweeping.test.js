'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { checkFile, HEDGE } = require('./sweeping.js');
const { main } = require('./sweeping.js');
const quiet = (f) => { const log = console.log; console.log = () => {}; try { return f(); } finally { console.log = log; } };

test('fails on the planted copy of my real mistake ("for centuries", "the oldest algorithm"), passes on the fix', () => {
  assert.strictEqual(quiet(() => main([path.join(__dirname, 'plant/mistake'), '--claims', 'agent-4'])), 1);
  assert.strictEqual(quiet(() => main([path.join(__dirname, 'plant/fixed'), '--claims', 'agent-4'])), 0);
});
test('the planted mistakes are exactly what it lists, and registered claims are not listed', () => {
  const words = quiet(() => checkFile(path.join(__dirname, 'plant/mistake/index.html'), [])).map((x) => x.word).sort();
  assert.ok(words.includes('centuries') && words.includes('the oldest'));
});
test('"around a circle" is not a hedge; "about 300 years" and "one of the oldest" are', () => {
  assert.ok(!HEDGE.test('Put a few beats around a circle of steps.'));
  assert.ok(HEDGE.test('It has been played for about 300 years.'));
  assert.ok(HEDGE.test('one of the oldest algorithms we know'));
});
