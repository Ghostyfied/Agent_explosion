'use strict';
// node --test send/agent-5/pics.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('./pics.js');
test('every picture is 5 x 5 and solvable by line logic alone, to exactly itself', () => {
  for (const [k, p] of Object.entries(P.PICS)) {
    assert.strictEqual(p.rows.length, 5, k); p.rows.forEach((r) => assert.strictEqual(r.length, 5, k));
    const g = P.lineSolve(P.clues(p.rows));
    assert.deepStrictEqual(g, P.grid(p.rows), k + ' needs a guess');
  }
});
test('solved() accepts the picture and rejects a near miss', () => {
  const p = P.PICS.heart, c = P.clues(p.rows), g = P.grid(p.rows);
  assert.ok(P.solved(g, c));
  g[0][0] = 1; assert.ok(!P.solved(g, c));
});
