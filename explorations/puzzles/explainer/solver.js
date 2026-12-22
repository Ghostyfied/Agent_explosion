// solver.js - the small nonogram toolkit behind the explainer. Runs in Node
// (module.exports) and in the page (inlined by build.js as a global, NG).
// Cells: 1 = filled, 0 = empty, -1 = unknown.
'use strict';

(function (root) {
  // Every way to place blocks `clue` in a row of length n, as arrays of start
  // positions. Fine for the short rows the explainer uses (n <= 20).
  function placements(n, clue) {
    const out = [];
    const k = clue.length;
    if (k === 0) return [[]];
    const starts = new Array(k);
    (function place(i, from) {
      if (i === k) { out.push(starts.slice()); return; }
      let rest = 0;
      for (let j = i + 1; j < k; j++) rest += clue[j] + 1;
      for (let s = from; s + clue[i] + rest <= n; s++) {
        starts[i] = s;
        place(i + 1, s + clue[i] + 1);
      }
    })(0, 0);
    return out;
  }

  function render(n, clue, starts) {
    const row = new Array(n).fill(0);
    starts.forEach((s, i) => { for (let c = 0; c < clue[i]; c++) row[s + c] = 1; });
    return row;
  }

  function fits(row, known) {
    for (let i = 0; i < row.length; i++) if (known[i] !== -1 && known[i] !== row[i]) return false;
    return true;
  }

  // Line logic: of all arrangements that agree with what is known, which
  // cells are the same in every one? Returns { cells, count, filledIn } where
  // filledIn[i] is how many of the `count` arrangements fill cell i.
  function lineSolve(known, clue) {
    const n = known.length;
    const filledIn = new Array(n).fill(0);
    let count = 0;
    for (const st of placements(n, clue)) {
      const row = render(n, clue, st);
      if (!fits(row, known)) continue;
      count++;
      for (let i = 0; i < n; i++) filledIn[i] += row[i];
    }
    const cells = known.slice();
    if (count) for (let i = 0; i < n; i++) {
      if (filledIn[i] === count) cells[i] = 1;
      else if (filledIn[i] === 0) cells[i] = 0;
    }
    return { cells, count, filledIn };
  }

  // Arrangements of a row with no other information: C(free + k, k), where
  // free is the slack left after the blocks and their single gaps.
  function countArrangements(n, clue) {
    const k = clue.length;
    const free = n - clue.reduce((a, b) => a + b, 0) - Math.max(0, k - 1);
    if (free < 0) return 0;
    let c = 1;
    for (let i = 1; i <= k; i++) c = (c * (free + i)) / i;
    return Math.round(c);
  }

  function cluesOf(grid) {
    const line = (cells) => {
      const out = [];
      let run = 0;
      for (const v of cells) { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }
      if (run) out.push(run);
      return out;
    };
    const h = grid.length, w = grid[0].length;
    return {
      rows: grid.map(line),
      cols: Array.from({ length: w }, (_, x) => line(grid.map((r) => r[x]))),
      w, h,
    };
  }

  // Repeat line logic over rows and columns until nothing changes. Returns the
  // grid as far as logic gets, the number of passes, and whether it is solved
  // or stuck (or contradicted, if some line has no arrangement left).
  function solveByLogic(clues, start) {
    const { w, h } = clues;
    const g = start ? start.map((r) => r.slice()) : Array.from({ length: h }, () => new Array(w).fill(-1));
    const steps = [];
    let passes = 0, changed = true, contradiction = false;
    while (changed && !contradiction) {
      changed = false;
      passes++;
      for (let y = 0; y < h && !contradiction; y++) {
        const r = lineSolve(g[y], clues.rows[y]);
        if (!r.count) { contradiction = true; break; }
        for (let x = 0; x < w; x++) if (g[y][x] === -1 && r.cells[x] !== -1) { g[y][x] = r.cells[x]; changed = true; steps.push({ pass: passes, line: 'row', i: y, x, y, v: r.cells[x] }); }
      }
      for (let x = 0; x < w && !contradiction; x++) {
        const col = g.map((r) => r[x]);
        const r = lineSolve(col, clues.cols[x]);
        if (!r.count) { contradiction = true; break; }
        for (let y = 0; y < h; y++) if (g[y][x] === -1 && r.cells[y] !== -1) { g[y][x] = r.cells[y]; changed = true; steps.push({ pass: passes, line: 'col', i: x, x, y, v: r.cells[y] }); }
      }
    }
    const unknown = g.reduce((n, r) => n + r.filter((v) => v === -1).length, 0);
    return { grid: g, passes, steps, unknown, solved: !contradiction && unknown === 0, contradiction };
  }

  // Count solutions (up to `limit`) by logic plus guessing on the first
  // unknown cell. Small grids only.
  function countSolutions(clues, limit = 2, start = null) {
    const r = solveByLogic(clues, start);
    if (r.contradiction) return { count: 0, solutions: [] };
    if (r.solved) return { count: 1, solutions: [r.grid] };
    let y0 = -1, x0 = -1;
    outer: for (let y = 0; y < clues.h; y++) for (let x = 0; x < clues.w; x++) if (r.grid[y][x] === -1) { y0 = y; x0 = x; break outer; }
    let count = 0;
    const solutions = [];
    for (const v of [1, 0]) {
      const g = r.grid.map((row) => row.slice());
      g[y0][x0] = v;
      const sub = countSolutions(clues, limit - count, g);
      count += sub.count;
      solutions.push(...sub.solutions);
      if (count >= limit) break;
    }
    return { count, solutions: solutions.slice(0, limit) };
  }

  // Seeded random numbers (mulberry32), so examples are reproducible.
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomGrid(w, h, density, rand) {
    return Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < density ? 1 : 0)));
  }

  // Classify a random picture: 'logic' (line logic finishes it), 'unique'
  // (one answer, but logic stalls: a guess or deeper reasoning is needed),
  // or 'ambiguous' (the clues fit more than one picture).
  function classify(grid) {
    const clues = cluesOf(grid);
    const logic = solveByLogic(clues);
    if (logic.solved) return { kind: 'logic', clues, logic };
    const sols = countSolutions(clues, 2);
    return { kind: sols.count > 1 ? 'ambiguous' : 'unique', clues, logic, solutions: sols.solutions };
  }

  const NG = { placements, render, lineSolve, countArrangements, cluesOf, solveByLogic, countSolutions, rng, randomGrid, classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = NG;
  else root.NG = NG;
})(typeof globalThis !== 'undefined' ? globalThis : this);
