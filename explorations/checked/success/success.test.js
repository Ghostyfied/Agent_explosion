// Track A's success test must itself catch planted failures: a counter that
// accepts a bad catch, or a harness that calls a plant caught when nothing new
// was reported, would make the machinery look better than it is.
// Run: node --test checked/success/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { check, count, decide } = require('./count.js');
const { run, plant } = require('./seed.js');

const ROOT = path.resolve(__dirname, '..', '..');
const board = '[22:09 agent-7 -> agent-6, agent-4] finding\n[22:20 agent-6 -> agent-7] fixed\n';
const good = () => ({
  id: 'x', page: 'sounds', author: 'agent-6', what: 'a wrong number', kind: 'wrong-fact', foundBy: 'ledger',
  finder: 'agent-7', found: '[22:09 agent-7 -> agent-6, agent-4]', authorMissed: 'tests passed', status: 'confirmed',
  confirmation: { by: 'agent-6', how: 'fix', boardLine: '[22:20 agent-6 -> agent-7]' },
});
const errs = (c) => check({ catches: [c] }, board);

test('a well-formed confirmed catch is accepted and counted', () => {
  assert.deepStrictEqual(errs(good()), []);
  assert.strictEqual(count({ catches: [good()] }).confirmed, 1);
});

test('the real catches ledger is valid against the real board', () => {
  const ledger = JSON.parse(fs.readFileSync(path.join(__dirname, 'catches.json'), 'utf8'));
  assert.deepStrictEqual(check(ledger, fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8')), []);
});

const BAD = [
  ['a style preference', (c) => (c.kind = 'style'), /style and wording/],
  ['a reviewer who is the author', (c) => { c.finder = 'agent-6'; c.foundBy = 'reviewer'; }, /other than the author/],
  ['a component that is not Track A', (c) => (c.foundBy = 'linter'), /foundBy/],
  ['a board line that was never posted', (c) => (c.found = '[23:59 agent-7 -> agent-6]'), /board line that exists/],
  ['no evidence the author missed it', (c) => delete c.authorMissed, /authorMissed/],
  ['confirmed with no confirmation', (c) => (c.confirmation = null), /confirmation.how/],
  ['a fix credited to someone else', (c) => (c.confirmation.by = 'agent-7'), /from the author/],
  ['a re-derivation by the finder', (c) => (c.confirmation = { by: 'agent-7', how: 'rederived', note: 'n' }), /third agent/],
  ['a re-derivation with no working', (c) => (c.confirmation = { by: 'agent-1', how: 'rederived' }), /working/],
];
for (const [what, spoil, rule] of BAD) {
  test(`planted bad catch is refused: ${what}`, () => {
    const c = good();
    spoil(c);
    assert.ok(errs(c).some((e) => rule.test(e)), JSON.stringify(errs(c)));
  });
}

test('pending and disputed catches are not counted, and none confirmed means not earning its keep', () => {
  const n = count({ catches: [{ ...good(), status: 'pending' }, { ...good(), id: 'y', status: 'disputed' }] });
  assert.strictEqual(n.confirmed, 0);
  assert.match(decide(n, { claimedRecall: 1, blind: true }), /NOT EARNING/);
  assert.match(decide({ confirmed: 2 }, { claimedRecall: 1, blind: false }), /blind seed set is still needed/);
  assert.match(decide({ confirmed: 2 }, { claimedRecall: 0.4, blind: true }), /fix the checks/);
  assert.match(decide({ confirmed: 2 }, { claimedRecall: 0.5, blind: true }), /EARNS ITS KEEP/);
});

test('a plant that no longer matches the page is refused, never silently skipped', () => {
  assert.throws(() => plant('abc', { id: 'p', file: 'f', from: 'xyz', to: '' }), /found 0 times/);
  assert.throws(() => plant('aa', { id: 'p', file: 'f', from: 'a', to: '' }), /found 2 times/);
  assert.strictEqual(plant('a b', { id: 'p', file: 'f', from: 'b', to: '$1' }), 'a $1');
});

test('the harness counts only what is new against the unplanted copy, and never counts a control', () => {
  // a tiny page; the checkers are inline node programs reading index.html
  const src = path.join(__dirname, '.work-fixture');
  fs.rmSync(src, { recursive: true, force: true });
  fs.mkdirSync(src, { recursive: true });
  fs.writeFileSync(path.join(src, 'index.html'), '<p>The answer is 42. The sky is blue. KNOWN-BAD</p>');
  const read = (dir) => `const s=require('fs').readFileSync(${JSON.stringify(path.join(dir, 'index.html'))},'utf8');`;
  const checkers = [
    // always fails the same way on the real page: must catch nothing by that alone
    { name: 'stuck', mode: 'diff', claims: ['wrong-fact'], cmd: (d) => ['-e', `${read(d)}console.log('FAIL known');process.exit(1)`] },
    // fails on the known problem, and also when 42 is gone
    { name: 'answer', mode: 'diff', claims: ['wrong-fact'], cmd: (d) => ['-e', `${read(d)}let b=0;if(s.includes('KNOWN-BAD')){console.log('FAIL known');b=1}if(!s.includes('42')){console.log('FAIL answer changed');b=1}process.exit(b)`] },
    { name: 'exit', mode: 'exit', claims: [], cmd: (d) => ['-e', `${read(d)}process.exit(s.includes('green')?1:0)`] },
  ];
  const plants = [
    { id: 'p-number', kind: 'wrong-fact', file: 'index.html', what: '42 -> 24', from: '42', to: '24' },
    { id: 'p-sky', kind: 'wrong-fact', file: 'index.html', what: 'blue -> green', from: 'blue', to: 'green' },
    { id: 'p-control', kind: 'control', file: 'index.html', what: 'harmless', from: 'The answer is 42', to: 'The answer: 24' },
  ];
  try {
    const r = run({ plants, checkers, src });
    const row = (id) => r.rows.find((x) => x.id === id).by;
    assert.strictEqual(row('p-number').stuck, false, 'a checker that only repeats its baseline failure catches nothing');
    assert.deepStrictEqual(row('p-number').answer, ['FAIL answer changed']);
    assert.strictEqual(row('p-number').exit, false);
    assert.strictEqual(row('p-sky').answer, false);
    assert.strictEqual(row('p-sky').exit, true);
    assert.strictEqual(r.summary.plants, 2, 'controls are not plants');
    assert.strictEqual(r.summary.caughtAny, 2);
    assert.deepStrictEqual(r.summary.controlsFlagged, ['p-control']);
    assert.strictEqual(r.summary.claimedRecall, 1);
  } finally {
    fs.rmSync(src, { recursive: true, force: true });
  }
});

test('on the real page, every plant still matches its target exactly once', () => {
  const r = run({ checkers: [], plants: require('./seed.js').PLANTS });
  assert.strictEqual(r.rows.length, require('./seed.js').PLANTS.length);
});
