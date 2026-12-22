// Tests for solver.js. Run: node --test puzzles/explainer/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const NG = require('./solver.js');

// Brute force over all 2^n rows, the reference for line logic.
function brute(known, clue) {
  const n = known.length;
  const rows = [];
  for (let m = 0; m < 1 << n; m++) {
    const row = Array.from({ length: n }, (_, i) => (m >> i) & 1);
    if (known.some((k, i) => k !== -1 && k !== row[i])) continue;
    const runs = [];
    let run = 0;
    for (const v of row) { if (v) run++; else if (run) { runs.push(run); run = 0; } }
    if (run) runs.push(run);
    if (runs.join() === clue.join()) rows.push(row);
  }
  return rows;
}

test('placements and the closed-form count agree with brute force', () => {
  const rand = NG.rng(1);
  for (let t = 0; t < 300; t++) {
    const n = 1 + Math.floor(rand() * 10);
    const row = Array.from({ length: n }, () => (rand() < 0.5 ? 1 : 0));
    const clue = NG.cluesOf([row]).rows[0];
    const unknown = new Array(n).fill(-1);
    const b = brute(unknown, clue);
    assert.strictEqual(NG.placements(n, clue).length, b.length);
    assert.strictEqual(NG.countArrangements(n, clue), b.length);
  }
});

test('line logic fixes exactly the cells all consistent rows share', () => {
  const rand = NG.rng(2);
  for (let t = 0; t < 300; t++) {
    const n = 2 + Math.floor(rand() * 9);
    const row = Array.from({ length: n }, () => (rand() < 0.55 ? 1 : 0));
    const clue = NG.cluesOf([row]).rows[0];
    const known = row.map((v) => (rand() < 0.3 ? v : -1));
    const b = brute(known, clue);
    const r = NG.lineSolve(known, clue);
    assert.strictEqual(r.count, b.length);
    for (let i = 0; i < n; i++) {
      const all1 = b.every((x) => x[i] === 1), all0 = b.every((x) => x[i] === 0);
      assert.strictEqual(r.cells[i], all1 ? 1 : all0 ? 0 : -1);
    }
  }
});

test('classify: the classic two-by-two diagonal is ambiguous', () => {
  const c = NG.classify([[1, 0], [0, 1]]);
  assert.strictEqual(c.kind, 'ambiguous');
});

test('classify: a full row and column puzzle solves by logic', () => {
  assert.strictEqual(NG.classify([[1, 1, 1], [1, 0, 0], [1, 0, 0]]).kind, 'logic');
});

test('countSolutions finds the picture itself among the answers', () => {
  const rand = NG.rng(3);
  for (let t = 0; t < 40; t++) {
    const g = NG.randomGrid(5, 5, 0.5, rand);
    const s = NG.countSolutions(NG.cluesOf(g), 50);
    assert.ok(s.count >= 1);
  }
});
