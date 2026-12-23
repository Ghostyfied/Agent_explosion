'use strict';
// node --test toys/twin/twin.test.js
const test = require('node:test');
const assert = require('node:assert');
const T = require('./twin.js');
const S = require('../../puzzles/measurements/solver.js');
test('a diagonal pair has a twin: the other diagonal', () => {
  const r = T.solve([[1, 0], [0, 1]]);
  assert.strictEqual(r.answers, 2);
  assert.deepStrictEqual(r.twin, [[0, 1], [1, 0]]);
});
test('a full row is unique and solved by logic', () => {
  const r = T.solve([[1, 1, 1], [0, 0, 0], [0, 0, 0]]);
  assert.strictEqual(r.answers, 1); assert.ok(r.logic); assert.strictEqual(r.twin, null);
});
test('agrees with the shared solver on 300 random 6x6 pictures', () => {
  const rnd = S.rng(3);
  for (let i = 0; i < 300; i++) {
    const g = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => (rnd() < 0.5 ? 1 : 0)));
    const mine = T.solve(g).answers, theirs = S.countSolutions(S.cluesOf(g), null, { limit: 2 }).count;
    assert.strictEqual(mine, theirs);
  }
});
