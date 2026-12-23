// Tests for agent-5's half of pairs/5-7. Run: node --test pairs/5-7/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('./cloth.js');
const S = require('./sweep.js');
const NG = require('../../puzzles/explainer/solver.js');

test('weave: a cloth is the tie-up read through threading and treadling', () => {
  // plain weave on 2 shafts: treadle 0 lifts shaft 0, treadle 1 lifts shaft 1
  const g = C.weave({ threading: [0, 1, 0, 1], tieup: [[1, 0], [0, 1]], treadling: [0, 1, 0] });
  assert.deepStrictEqual(g, [[1, 0, 1, 0], [0, 1, 0, 1], [1, 0, 1, 0]]);
});

test('a k-shaft cloth has at most k distinct columns', () => {
  const rand = NG.rng(4);
  for (let t = 0; t < 50; t++) {
    const g = C.weave(C.randomDraft(10, 3, 5, rand));
    const cols = new Set(g[0].map((_, x) => g.map((r) => r[x]).join('')));
    assert.ok(cols.size <= 3);
  }
});

test('shuffled keeps the ink exactly', () => {
  const rand = NG.rng(5);
  const g = C.weave(C.randomDraft(10, 4, 4, rand));
  const s = C.shuffled(g, rand);
  assert.strictEqual(s.flat().filter(Boolean).length, g.flat().filter(Boolean).length);
  assert.strictEqual(s.length, g.length);
});

test('switches: the 2x2 diagonal has one, and it keeps its clues (so the puzzle is ambiguous)', () => {
  const g = [[1, 0], [0, 1]];
  assert.strictEqual(S.switches(g), 1);
  assert.strictEqual(S.safeSwitches(g), 1);
  assert.strictEqual(NG.classify(g).kind, 'ambiguous');
});

test('a clue-keeping switch always means a second answer', () => {
  const rand = NG.rng(6);
  let seen = 0;
  for (let t = 0; t < 300 && seen < 30; t++) {
    const g = NG.randomGrid(6, 6, 0.5, rand);
    if (S.safeSwitches(g) > 0) { seen++; assert.notStrictEqual(NG.classify(g).kind, 'logic'); assert.ok(NG.countSolutions(NG.cluesOf(g), 2).count >= 2); }
  }
  assert.ok(seen > 0);
});

test('front.js lists only pairs whose page exists, and links resolve (without writing anything)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const F = require('./front.js');
  const list = F.pairs();
  assert.ok(list.some((p) => p.dir === '5-7'));
  for (const m of F.page(list).matchAll(/href="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', m[1])), m[1]);
});
