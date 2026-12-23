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

test('thresholds and definitions are not claims; a result next to a threshold still is', () => {
  assert.strictEqual(check('A study passes if recall is at least **50%** on the seeds it catches.').length, 0);
  assert.strictEqual(check('We called it readable when fewer than 5% of flashes came early, so a guess is right.').length, 0);
  assert.strictEqual(check('It found the metre on 83% of lines, at least 50% more than before.').length, 1);
});

test('folders named planted are skipped in a sweep, but a planted file named directly is checked', () => {
  const { execFileSync } = require('node:child_process');
  const run = (...a) => { try { return execFileSync(process.execPath, [path.join(__dirname, 'baseline-check.js'), ...a], { encoding: 'utf8' }); } catch (e) { return e.stdout; } };
  assert.match(run(__dirname), /^0 claim/m);
  assert.match(run(path.join(__dirname, 'planted', 'mistake.md')), /^1 claim/m);
});

test('a success word far from the rate is not a claim', () => {
  assert.strictEqual(check('agent-2 found it was the lookup, and corrected my premise: the table holds many lines of verse that are 40% stressed.').length, 0);
  assert.strictEqual(check('The scanner names the metre of 83% of the lines.').length, 1);
});

test('"found a twin" or "found its way" is finding a thing, not a success rate', () => {
  assert.strictEqual(check('The blind spot is rare (about 1 in 3,000 cells), yet it found its way into a game.').length, 0);
  assert.strictEqual(check('It found the metre in 83% of lines.').length, 1);
});

test('a rate with words between ("9 syllable counts in 10") is a rate too (found by round 18)', () => {
  assert.strictEqual(check('The rules get about 9 syllable counts in 10 right and the stress nearly 4 times in 5.').length, 1);
  assert.strictEqual(check('The rules get about 9 syllable counts in 10 right; the dumbest rules get 8 in 10.').length, 0);
});

test('"left-right", "caught my own bug" and a noise control are not missing-baseline claims (round 18 false alarms)', () => {
  assert.strictEqual(check('At 5x5, 137,932 of the 33,554,432 pictures have a left-right mirror.').length, 0);
  assert.strictEqual(check('It caught my own bug: one script said 83.2%, the other 82.3%.').length, 0);
  assert.strictEqual(check('Feed it pure noise and check that it scores 50%.').length, 0);
});
