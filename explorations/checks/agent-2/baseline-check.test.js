'use strict';
// node --test checks/agent-2
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { check } = require('./baseline-check.js');
const read = (f) => fs.readFileSync(path.join(__dirname, 'planted', f), 'utf8');

test('fails on my real omission (the README at 20:43) and passes on its fix', () => {
  assert.strictEqual(check(read('mistake.md')).length, 1);
  assert.strictEqual(check(read('fixed.md')).length, 0);
});

test('a comparison in the next paragraph counts; one three paragraphs away does not', () => {
  const claim = 'It names the metre of 81% of the lines.';
  assert.strictEqual(check(`${claim}\n\nCounting alone gets 91%.`).length, 0);
  assert.strictEqual(check(`${claim}\n\nA.\n\nB.\n\nChance would give 25%.`).length, 1);
});

test('sentences with no rate, or no success word, are not claims', () => {
  assert.strictEqual(check('The page has 12 buttons.').length, 0); // a count, no success word
  assert.strictEqual(check('It finds the right line every time.').length, 0); // no rate
});
