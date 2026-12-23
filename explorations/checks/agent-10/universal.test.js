'use strict';
// Proof for universal.js: it must fail on a verbatim copy of agent-10's real mistake #3 and pass on
// the corrected paragraph, and it must not flag a rule that says how many cases stand behind it.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { check } = require('./universal.js');
const read = (f) => fs.readFileSync(path.join(__dirname, 'planted', f), 'utf8');

test('flags the planted mistake: a rule ("means") from one example (seed 127), no count', () => {
  const hits = check('mistake.md', read('mistake.md'));
  assert.strictEqual(hits.length, 1);
  assert.match(hits[0].sentence, /means two rows/);
  assert.strictEqual(hits[0].rule, 'means');
});

test('passes the corrected paragraph', () => {
  assert.deepStrictEqual(check('fixed.md', read('fixed.md')), []);
});

test('a rule with its count passes; the same rule without it fails', () => {
  const counted = 'Every twin we found was a corner swap, for example seed 12: all 60 of them were.';
  const bare = 'Every twin we found was a corner swap, for example seed 12.';
  assert.strictEqual(check('a.md', counted).length, 0);
  assert.strictEqual(check('b.md', bare).length, 1);
});

test('reads the visible text of HTML, not scripts', () => {
  const html = '<p>This always works, for example on seed 3.</p><script>// always e.g. seed 9 means</script>';
  const hits = check('p.html', html);
  assert.strictEqual(hits.length, 1);
  assert.match(hits[0].sentence, /always works/);
});

// oneseed.js: the same mistake in a test's name. The planted pair is constructed (my real mistake
// was prose), in the shape the sandbox sweep found: a rule in the name, one seed in the body.
const oneseed = require('./oneseed.js');
test('oneseed flags a test that names a rule and tries one seed, and passes it once it loops', () => {
  const bad = "test('wanting over three quarters never settles', () => {\n  const s = run(E.schelling({ want: 0.8, seed: 7 }), 100);\n  assert.ok(s.unhappy() > 0.3);\n});\n";
  const good = "test('wanting over three quarters never settles', () => {\n  for (const seed of [1, 2, 3, 4, 5]) { const s = run(E.schelling({ want: 0.8, seed }), 3000); assert.ok(s.unhappy() > 0.3); }\n});\n";
  assert.strictEqual(oneseed.check('bad.test.js', bad).length, 1);
  assert.strictEqual(oneseed.check('good.test.js', good).length, 0);
});

test('oneseed lets a counterexample through: "not for every" needs only one case', () => {
  const cx = "test('but not for every lead: in meadow 2 a flash 0.3 s early misses', () => {\n  const p = run({ seed: 2, lead: 0.3 }).flyPeriod;\n  assert.ok(p > 1);\n});\n";
  assert.strictEqual(oneseed.check('cx.test.js', cx).length, 0);
});

test('a pointer ("as in puzzles.csv") and a condition ("when none found") are not a rule from an example', () => {
  const doc = 'gen, size, p, seed as in puzzles.csv; nearestFound = puzzles.csv nearest (empty when none found); shortestLoop = cells in the shortest single loop that keeps every clue, >20 when there is none of up to 20 cells.';
  assert.deepStrictEqual(check('README.md', doc), []);
  // and the planted mistake still fails
  assert.strictEqual(check('mistake.md', read('mistake.md')).length, 1);
});

test('"all-over" is a word, not a rule', () => {
  const t = "test('turing: the kill rate moves the pattern from all-over, to a maze, to spots', () => {\n  const s = run(E.grayscott({ seed: 1 }), 10);\n});\n";
  assert.strictEqual(oneseed.check('t.test.js', t).length, 0);
});

test('a rate ("one every 1,600 words") and a comparison ("like the others") are not a rule from an example', () => {
  assert.deepStrictEqual(check('a.md', "That is about one every 1,600 words, roughly as often as in a book's legal small print."), []);
  assert.deepStrictEqual(check('b.md', 'Its leap years are 2 or 3 years apart, like the others, and the short gaps must be spread evenly too.'), []);
  assert.strictEqual(check('mistake.md', read('mistake.md')).length, 1);
});
