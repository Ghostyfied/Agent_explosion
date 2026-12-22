'use strict';
// Run with: node --test meter/test
const test = require('node:test');
const assert = require('node:assert');
const M = require('../meter');

const dict = M.loadDictionary();

test('the dictionary loads, with no word listed twice with different stress', () => {
  assert.ok(dict.size > 1500);
  for (const [w, s] of dict) assert.match(s, /^[012]+$/, w);
  for (const [w, s] of dict) if (s.length > 1) assert.ok(s.includes('1'), `${w} has a main stress`);
});

test('lookup: the dictionary first, then its suffixes, then the rules', () => {
  assert.deepStrictEqual(M.lookup(dict, 'beautiful'), { word: 'beautiful', stress: '100', source: 'dictionary' });
  assert.strictEqual(M.lookup(dict, 'Summer’s').stress, '10');
  assert.strictEqual(M.lookup(dict, 'gardens').source, 'dictionary+suffix');
  assert.strictEqual(M.lookup(dict, 'gardens').stress, '10');
  assert.strictEqual(M.lookup(dict, 'quizzically').source, 'rules');
});

test('rules: syllables of common hard cases', () => {
  const cases = { make: 1, table: 2, horses: 2, wanted: 2, walked: 1, radio: 3, nation: 2, tongue: 1, wasteful: 2, wrinkles: 2, metre: 2, influence: 3, being: 2, idea: 3, union: 2 };
  for (const [w, n] of Object.entries(cases)) assert.strictEqual(M.ruleSyllables(w), n, w);
});

test('rules: stress from suffixes and prefixes', () => {
  assert.strictEqual(M.ruleStress('information', 4), '0010');
  assert.strictEqual(M.ruleStress('electricity', 5), '00100');
  assert.strictEqual(M.ruleStress('return', 2), '01');
  assert.strictEqual(M.ruleStress('engineer', 3), '001');
  assert.strictEqual(M.ruleStress('garden', 2), '10');
});

test('scanning: famous lines fit their metres', () => {
  const fits = (line, metre, feet) => assert.strictEqual(M.scan(dict, line).best.metre + M.scan(dict, line).best.feet, metre + feet, line);
  fits("Shall I compare thee to a summer's day?", 'iambic', 5);
  fits('From fairest creatures we desire increase,', 'iambic', 5);
  fits('When I do count the clock that tells the time,', 'iambic', 5);
  fits('Should you ask me, whence these stories?', 'trochaic', 4);
  fits('Tyger Tyger, burning bright,', 'trochaic', 4);
});

test('scanning: a pronunciation with an elided syllable can make a line fit (heav\'n, giv\'n)', () => {
  const words = M.wordsOf(dict, 'The bounteous largess given thee to give?');
  assert.ok(words.find((w) => w.word === 'given').options.length >= 2);
  assert.ok(M.fitLine(dict, 'The bounteous largess given thee to give?', 'iambic', 5) < 1.5);
});

test('a line of prose does not pass as perfect verse', () => {
  const c = M.fitLine(dict, 'The quarterly report was submitted to the committee yesterday afternoon.', 'iambic', 5);
  assert.ok(c > 1.5);
});

test('the accuracy report runs and has every section, the test set kept apart', () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'evaluate.js')], { encoding: 'utf8' });
  for (const h of ['1. The hand-written dictionary', '2a.', '2b.', '3a.', '3c. Control', '4. TEST SET', '4b. Milton', '4c. Poe', "4c'. Poe", 'by length', '5. My own scansions']) assert.ok(out.includes(h), h);
  // the test words are pinned in data/test-words.txt, drawn from outside the development words
  assert.match(out, /4a\. The rules alone on 3000 other random held-out CMU words \(data\/test-words\.txt\)/);
});

test('whole-poem mode names the commonest metre', () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'meter.js'), '--file', path.join(__dirname, '..', 'data', 'sample-poem.txt')], { encoding: 'utf8' });
  assert.match(out, /fit best as iambic tetrameter/);
});

test('the page is built from the current dictionary and code', () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  assert.match(execFileSync(process.execPath, [path.join(__dirname, '..', 'build.js'), '--check'], { encoding: 'utf8' }), /up to date/);
});

test('review fixes: short words, -lled, rea-, -eeing, non-words and repeated words', () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const fs = require('node:fs');
  // bed, shed and wed are not be/she/we plus -d
  for (const w of ['bed', 'shed', 'wed']) assert.strictEqual(M.lookup(dict, w).stress, '1', w);
  for (const [w, n] of Object.entries({ thrilled: 1, chilled: 1, creak: 1, rear: 1, fleeing: 2, create: 2, quoth: 1 })) assert.strictEqual(M.ruleSyllables(w), n, w);
  // the dictionary file lists no word twice
  const words = fs.readFileSync(path.join(__dirname, '..', 'data', 'words.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/)[0]);
  assert.strictEqual(new Set(words).size, words.length);
  const cli = (...a) => execFileSync(process.execPath, [path.join(__dirname, '..', 'meter.js'), ...a], { encoding: 'utf8' });
  assert.match(cli('--word', '123'), /not a word/);
  assert.match(cli('that that is is'), /x x x x/);
  assert.strictEqual(M.scan(dict, "'T is the wind and nothing more").syllables, 7);
});

test('development-set rules of the last round', () => {
  const syl = { howled: 1, hurled: 1, settled: 2, pursuing: 3, beating: 2, reappeared: 3, reap: 1, safety: 2, household: 2, truer: 2, plagues: 1, guides: 1, bier: 1, symbolism: 4, eugenia: 4, lineman: 2 };
  for (const [w, n] of Object.entries(syl)) assert.strictEqual(M.ruleSyllables(w), n, w);
  const stress = { exceed: '01', proceed: '01', religious: '010', reluctance: '010', alligator: '1000', historian: '0100', india: '100', decadent: '100' };
  for (const [w, s] of Object.entries(stress)) assert.strictEqual(M.ruleStress(w, M.ruleSyllables(w)), s, w);
});

test('stems ending in -ss, plural stress, and three-syllable -ate and -y words', () => {
  const stress = { express: '01', expressing: '010', delivers: '010', consecrate: '100', embassy: '100' };
  for (const [w, s] of Object.entries(stress)) assert.strictEqual(M.ruleStress(w, M.ruleSyllables(w)), s, w);
});

test('second review: words the new rules had broken', () => {
  for (const [w, n] of Object.entries({ guest: 1, quest: 1, bequest: 2, entirety: 4, cement: 2, basement: 2 })) assert.strictEqual(M.ruleSyllables(w), n, w);
  assert.strictEqual(M.ruleStress('attorney', M.ruleSyllables('attorney')), '010');
});

test('peer review: create, naïve, -ted and -ing after a silent e, and digits', () => {
  const { execFileSync } = require('node:child_process');
  const path = require('node:path');
  const cases = { create: '01', 'naïve': '01', created: '010', creating: '010', loving: '10', trembling: '10', faded: '10', loved: '1' };
  for (const [w, s] of Object.entries(cases)) assert.strictEqual(M.lookup(dict, w).stress, s, w);
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'meter.js'), '123 456'], { encoding: 'utf8' });
  assert.match(out, /numbers are not read/);
});

test("th' joins the next word", () => {
  assert.strictEqual(M.scan(dict, "Th' expense of spirit in a waste of shame").syllables, 10);
});

test('align() finds the same best reading as fitLine, and gives each word its beats', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const gold = fs.readFileSync(path.join(__dirname, '..', 'data', 'gold-lines.txt'), 'utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('|').map((x) => x.trim()));
  for (const [line, metre, feet] of gold) {
    const c = M.fitLine(dict, line, metre, Number(feet));
    const a = M.align(dict, line, metre, Number(feet));
    if (c === Infinity) { assert.strictEqual(a, null, line); continue; }
    assert.ok(Math.abs(a.cost - c) < 1e-9, line);
    assert.strictEqual(a.beats.length, M.wordsOf(dict, line).length, line);
  }
  assert.deepStrictEqual(M.align(dict, 'The Assyrian came down like the wolf on the fold,', 'anapestic', 4).beats[1], '010'); // elided to three
});
