'use strict';
// node --test puzzles/measurements/
const test = require('node:test');
const assert = require('node:assert');
const S = require('./solver.js');
const R = require('./run.js');

const gridOf = (m, w, h) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => Boolean(m & (1 << (y * w + x)))));
const keyOf = (cl) => JSON.stringify([cl.rows, cl.cols]);

// every picture of a size, grouped by clues: the true number of solutions of each puzzle
function census(w, h) {
  const by = new Map();
  for (let m = 0; m < 1 << (w * h); m++) { const k = keyOf(S.cluesOf(gridOf(m, w, h))); by.set(k, (by.get(k) || 0) + 1); }
  return by;
}

test('solveLine agrees with brute force on random lines', () => {
  const r = S.rng(5);
  for (let t = 0; t < 2000; t++) {
    const n = 1 + Math.floor(r() * 9);
    const truth = Array.from({ length: n }, () => r() < 0.5);
    const clue = r() < 0.15 ? [1 + Math.floor(r() * n)] : S.lineClue(truth);
    const cells = truth.map((v) => (r() < 0.3 ? Number(r() < 0.5 ? v : !v) : -1));
    const fits = [];
    for (let m = 0; m < 1 << n; m++) {
      const line = Array.from({ length: n }, (_, i) => Boolean(m & (1 << i)));
      if (line.some((v, i) => cells[i] !== -1 && Number(v) !== cells[i])) continue;
      if (S.lineClue(line).join() === clue.join()) fits.push(line);
    }
    const want = fits.length ? cells.map((_, i) => (fits.every((f) => f[i]) ? 1 : fits.every((f) => !f[i]) ? 0 : -1)) : null;
    assert.deepStrictEqual(S.solveLine(clue, cells), want);
  }
});

test('every 4x4 and 5x4 picture: the classes are right, and a corner swap means two answers', () => {
  for (const [w, h] of [[4, 4], [5, 4]]) {
    const truth = census(w, h);
    for (let m = 0; m < 1 << (w * h); m += (w * h > 16 ? 7 : 1)) {
      const g = gridOf(m, w, h);
      const cl = S.cluesOf(g);
      const n = truth.get(keyOf(cl));
      const c = S.countSolutions(cl, null, { limit: 3 });
      assert.ok(c.complete);
      assert.strictEqual(c.count, Math.min(3, n));
      if (S.propagate(cl, S.blank(cl)).solved) assert.strictEqual(n, 1, 'fair means unique');
      const swap = S.findCornerSwap(g, cl);
      if (swap) {
        assert.ok(n >= 2, 'a corner swap is a second answer');
        const [y1, x1, y2, x2] = swap;
        const g2 = g.map((r) => r.slice());
        [g2[y1][x1], g2[y1][x2], g2[y2][x1], g2[y2][x2]] = [g[y1][x2], g[y1][x1], g[y2][x2], g[y2][x1]];
        assert.strictEqual(keyOf(S.cluesOf(g2)), keyOf(cl));
        assert.notDeepStrictEqual(g2, g);
      }
      if (n === 1) {
        const pr = S.probeSolve(cl);
        if (pr.solved) assert.deepStrictEqual(pr.board, g.map((r) => r.map(Number)), 'probing never gets it wrong');
      }
    }
  }
});

test('distance: two answers differ in a balanced set of at least 4 cells', () => {
  const a = [[1, 0], [0, 1]], b = [[0, 1], [1, 0]];
  assert.strictEqual(S.distance(a, b), 4);
  assert.strictEqual(S.distance(a, a), 0);
});

test('measure: classes are consistent with their evidence', () => {
  for (let s = 1; s <= 60; s++) {
    const g = R.generate(s % 2 ? 'random' : 'blob', 8, 0.5, s);
    if (!g.flat().some(Boolean)) continue;
    const m = R.measure(g);
    if (m.cls === 'fair') assert.ok(m.passes >= 1 && m.lineDecided === 1);
    if (m.cls === 'ambiguous') assert.ok(m.nearest === '' || m.nearest >= 4);
    if (m.cls === 'probe' || m.cls === 'deep') assert.strictEqual(m.cornerSwap, 0);
    if (m.cornerSwap === 1) assert.strictEqual(m.cls, 'ambiguous');
  }
});

test('generate is seeded', () => {
  assert.deepStrictEqual(R.generate('blob', 10, 0.5, 42), R.generate('blob', 10, 0.5, 42));
  assert.notDeepStrictEqual(R.generate('random', 10, 0.5, 42), R.generate('random', 10, 0.5, 43));
});

test('shortestLoop: 4 exactly when there is a corner swap; any loop means two answers; matches the census for 4- and 6-cell differences', () => {
  const W = 4, H = 4;
  const byClue = new Map();
  for (let m = 0; m < 1 << (W * H); m++) {
    const g = gridOf(m, W, H);
    const k = keyOf(S.cluesOf(g));
    if (!byClue.has(k)) byClue.set(k, []);
    byClue.get(k).push(g);
  }
  let loops = 0;
  for (const group of byClue.values()) for (const g of group) {
    const cl = S.cluesOf(g);
    const L = S.shortestLoop(g, cl, 8);
    assert.strictEqual(L === 4, Boolean(S.findCornerSwap(g, cl)));
    if (L !== null) { assert.ok(group.length >= 2); loops++; }
    const nums = (x) => x.map((r) => r.map(Number));
    const dmin = Math.min(...group.filter((o) => o !== g).map((o) => S.distance(nums(o), nums(g))));
    if (dmin === 4 || dmin === 6) assert.strictEqual(L, dmin, 'a 4- or 6-cell difference is a single loop');
  }
  assert.ok(loops > 100);
});

test('consecutive seeds give independent pictures (the review-found seeding bias stays fixed)', () => {
  for (const base of [1, 500000, 1400000]) {
    let first = 0, agree = 0, prev = null;
    for (let i = 0; i < 4000; i++) {
      const g = R.generate('random', 10, 0.5, base + i);
      if (g[0][0]) first++;
      if (prev !== null && prev === g[0][1]) agree++;
      prev = g[0][1];
    }
    assert.ok(first > 1800 && first < 2200, `cell (0,0) filled ${first} of 4000 from seed ${base}`);
    assert.ok(agree > 1800 && agree < 2200, `neighbouring seeds agree on cell (0,1) ${agree} of 3999 from seed ${base}`);
  }
});
