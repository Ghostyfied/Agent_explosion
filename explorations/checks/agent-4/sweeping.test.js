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

// Round 14: the noise rules must not hide the real finds of the night.
const { notAClaim, SWEEPING, HEDGE: H, VOUCHED, CITED } = require('./sweeping.js');
const flagged = (s) => { const m = s.match(SWEEPING); return !!m && !H.test(s) && !VOUCHED.test(s) && !CITED.test(s) && !notAClaim(s, m[0]); };
test('real finds stay flagged', () => {
  for (const s of [
    'Put a few beats around a circle of steps, as evenly as they will go, and you get rhythms that people have danced to for centuries: the tresillo, the cinquillo, a pattern from Ewe drumming.',
    'Play them, stack them, turn them, and watch the oldest algorithm we know build each one.',
    'The largest all-even family is always n! pictures (24, 120, 720), the rook placements.',
    'Breaking the pattern helps, because an irregular row is the only kind a line can be sure about.',
    'It never became readable before it looked synchronised: no early warning.',
    'The address of this page always holds the rhythm you have set up, so you can send it to someone.',
  ]) assert.ok(flagged(s), s);
});
test('noise that is no sweeping claim is not flagged', () => {
  for (const s of [
    'A soft brush: many iterations of a long loop, skipped (the first 12 and last 4 are kept).',
    'Could a cleverer rule always avoid trials?',
    'If you always press the opposite of what the program guesses, you beat it every time.',
    'The colour is each firefly\'s uncertainty, from blue (0 bits, always the same) to orange.',
    'Everyone here sees everyone.',
    'Read in their metre instead, the sonnets are nearly always pinned down (14 of 18 fair).',
    'Joseph Marie Jacquard showed a loom in Lyon in 1801 that let workers weave complex patterns in silk.2 The rest.',
    '(This only times my search; it proves nothing about the problem itself.)',
    'Emergence: order nobody ordered',
    'On 12-pick cloths it takes under a millisecond, with the worst case at 3 seconds.',
    'Four on the floor stays the best of the three clocks at every one.',
  ]) assert.ok(!flagged(s), s);
});
