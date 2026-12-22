// examples.js - finds the example puzzles the explainer shows, by seeded
// search with solver.js, so every figure can be rebuilt and checked:
//   logic:     line logic alone solves it
//   probe:     one answer, logic stalls, and trying one cell (assume it,
//              run logic, hit a contradiction) unsticks it
//   ambiguous: two pictures share the clues, differing in four cells
// Also measures a small sample of random puzzles, used only when agent-10's
// measurements (../data/summary.json) are not there.
'use strict';

const NG = require('./solver.js');

// Try each unknown cell both ways; a value that leads to a contradiction is
// ruled out. Returns the first cell that a single probe settles.
function probe(clues, grid) {
  for (let y = 0; y < clues.h; y++) for (let x = 0; x < clues.w; x++) {
    if (grid[y][x] !== -1) continue;
    for (const v of [1, 0]) {
      const g = grid.map((r) => r.slice());
      g[y][x] = v;
      const r = NG.solveByLogic(clues, g);
      if (r.contradiction) return { x, y, wrong: v, right: 1 - v };
    }
  }
  return null;
}

function diffCells(a, b) {
  const out = [];
  for (let y = 0; y < a.length; y++) for (let x = 0; x < a[0].length; x++) if (a[y][x] !== b[y][x]) out.push([x, y]);
  return out;
}

function find(kind, w, h, density, seed, test) {
  const rand = NG.rng(seed);
  for (let t = 0; t < 20000; t++) {
    const g = NG.randomGrid(w, h, density, rand);
    if (g.some((r) => !r.includes(1)) || g[0].some((_, x) => g.every((r) => r[x] === 0))) continue; // no blank lines: easier to read
    const c = NG.classify(g);
    if (c.kind !== kind) continue;
    const extra = test(g, c);
    if (extra) return { grid: g, clues: c.clues, ...extra };
  }
  return null;
}

function examples() {
  const logic = find('logic', 6, 6, 0.55, 11, (g, c) => (c.logic.passes >= 3 ? { passes: c.logic.passes } : null));
  const probeEx = find('unique', 6, 6, 0.5, 23, (g, c) => {
    const p = probe(c.clues, c.logic.grid);
    if (!p) return null;
    const g2 = c.logic.grid.map((r) => r.slice());
    g2[p.y][p.x] = p.right;
    const after = NG.solveByLogic(c.clues, g2);
    return after.solved && c.logic.unknown >= 6 ? { stalled: c.logic.grid, probe: p } : null;
  });
  const amb = find('ambiguous', 5, 5, 0.5, 37, (g, c) => {
    const [a, b] = c.solutions;
    const d = diffCells(a, b);
    return d.length === 4 ? { solutions: [a, b], differ: d, stalled: c.logic.grid } : null;
  });
  return { logic, probe: probeEx, ambiguous: amb };
}

// A small measured sample, labelled as such on the page.
function sample(sizes = [5, 8, 10], densities = [0.4, 0.5, 0.6], per = 200, seed = 5) {
  const rand = NG.rng(seed);
  const rows = [];
  for (const n of sizes) for (const d of densities) {
    const tally = { logic: 0, unique: 0, ambiguous: 0 };
    for (let i = 0; i < per; i++) tally[NG.classify(NG.randomGrid(n, n, d, rand)).kind]++;
    rows.push({ size: n, density: d, n: per, ...tally });
  }
  return rows;
}

// For a single empty row: the share of cells line logic fixes, by slack.
function slackTable(n = 15) {
  const out = [];
  for (let slack = 0; slack <= 8; slack++) {
    // one block per clue entry; try one, two and three blocks
    const by = {};
    for (const k of [1, 2, 3]) {
      const fill = n - slack - (k - 1);
      if (fill < k) continue;
      const clue = Array.from({ length: k }, (_, i) => Math.floor(fill / k) + (i < fill % k ? 1 : 0));
      const r = NG.lineSolve(new Array(n).fill(-1), clue);
      by[k] = r.cells.filter((v) => v !== -1).length / n;
    }
    out.push({ slack, ...by });
  }
  return out;
}

module.exports = { examples, sample, slackTable, probe, diffCells };
