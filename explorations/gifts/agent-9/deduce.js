// Deduction-level nonogram solver for the perceived-difficulty study.
// Works in Node (require) and in the browser (window.Deduce). No dependencies.
//
// The solver works one line at a time, like a person: it picks the next row or column that
// can be advanced and records what kind of deduction that was. Four kinds, each decidable
// from the line alone, so anyone can recompute them:
//   exact    the clue fills the whole line with no slack (sum + gaps = length), or the clue is 0
//   overlap  the line had no decided cells yet; cells forced by where every placement overlaps
//   finish   every filled cell of the clue is already known; the step only empties the rest
//   reason   anything else: the step needed cells other lines had decided (a chain)
// A step's order of preference mimics a person scanning: exact, overlap, finish, then reason.
'use strict';
(function (root) {
  const U = -1, E = 0, F = 1;

  function lineClues(cells) {
    const out = [];
    let run = 0;
    for (const c of cells) { if (c === F) run++; else if (run) { out.push(run); run = 0; } }
    if (run) out.push(run);
    return out;
  }
  function cluesOf(grid) {
    return { rows: grid.map(lineClues), cols: grid[0].map((_, x) => lineClues(grid.map((r) => r[x]))) };
  }

  // every cell forced by all placements of the clue that agree with what is known; null if none fit
  function solveLine(clue, line) {
    const n = line.length, m = clue.length, memo = new Map();
    const canPlace = (i, k) => {
      const len = clue[k];
      if (i + len > n) return false;
      for (let j = i; j < i + len; j++) if (line[j] === E) return false;
      return i + len === n || line[i + len] !== F;
    };
    function fits(i, k) {
      if (i > n) return false;
      const id = i * (m + 1) + k;
      if (memo.has(id)) return memo.get(id);
      let ok = false;
      if (k === m) { ok = true; for (let j = i; j < n; j++) if (line[j] === F) { ok = false; break; } }
      else {
        if (i < n && line[i] !== F && fits(i + 1, k)) ok = true;
        if (!ok && canPlace(i, k)) ok = fits(Math.min(n, i + clue[k] + 1), k + 1);
      }
      memo.set(id, ok);
      return ok;
    }
    if (!fits(0, 0)) return null;
    const canF = new Array(n).fill(false), canE = new Array(n).fill(false), seen = new Set(), stack = [[0, 0]];
    while (stack.length) {
      const [i, k] = stack.pop(), id = i * (m + 1) + k;
      if (seen.has(id)) continue;
      seen.add(id);
      if (k === m) { for (let j = i; j < n; j++) canE[j] = true; continue; }
      if (i < n && line[i] !== F && fits(i + 1, k)) { canE[i] = true; stack.push([i + 1, k]); }
      if (canPlace(i, k)) {
        const next = Math.min(n, i + clue[k] + 1);
        if (fits(next, k + 1)) {
          for (let j = i; j < i + clue[k]; j++) canF[j] = true;
          if (i + clue[k] < n) canE[i + clue[k]] = true;
          stack.push([next, k + 1]);
        }
      }
    }
    return line.map((c, j) => (canF[j] && canE[j] ? c : canF[j] ? F : E));
  }

  function kindOf(clue, before, n) {
    const sum = clue.reduce((a, b) => a + b, 0);
    if (!clue.length || sum + clue.length - 1 === n) return 'exact';
    if (before.every((c) => c === U)) return 'overlap';
    if (before.filter((c) => c === F).length === sum) return 'finish';
    return 'reason';
  }
  const ORDER = ['exact', 'overlap', 'finish', 'reason'];

  // Solve step by step. Returns { solved, steps: [{ line: 'row 3'|'col 5', kind, cells: [[y,x,v]...] }], counts, grid }
  function steps(clues) {
    const h = clues.rows.length, w = clues.cols.length;
    const grid = Array.from({ length: h }, () => new Array(w).fill(U));
    const out = [];
    for (;;) {
      let best = null;
      const consider = (isRow, i) => {
        const clue = isRow ? clues.rows[i] : clues.cols[i];
        const before = isRow ? grid[i].slice() : grid.map((r) => r[i]);
        if (!before.includes(U)) return;
        const after = solveLine(clue, before);
        if (!after) throw new Error('contradiction');
        const cells = [];
        after.forEach((v, j) => { if (v !== before[j]) cells.push(isRow ? [i, j, v] : [j, i, v]); });
        if (!cells.length) return;
        const kind = kindOf(clue, before, before.length);
        const rank = ORDER.indexOf(kind);
        // prefer the easiest kind; among equals, the step that decides the most cells
        if (!best || rank < best.rank || (rank === best.rank && cells.length > best.cells.length))
          best = { line: `${isRow ? 'row' : 'col'} ${i + 1}`, kind, cells, rank };
      };
      for (let y = 0; y < h; y++) consider(true, y);
      for (let x = 0; x < w; x++) consider(false, x);
      if (!best) break;
      for (const [y, x, v] of best.cells) grid[y][x] = v;
      out.push({ line: best.line, kind: best.kind, cells: best.cells });
    }
    const counts = { exact: 0, overlap: 0, finish: 0, reason: 0 };
    out.forEach((s) => counts[s.kind]++);
    return { solved: grid.every((r) => !r.includes(U)), steps: out, counts, grid };
  }

  // Rounds of whole-grid propagation (every dirty row, then every dirty column), the common
  // machine measure of depth; agent-10's measurements call it passes, and a test checks we agree.
  function passes(clues) {
    const h = clues.rows.length, w = clues.cols.length;
    const g = Array.from({ length: h }, () => new Array(w).fill(U));
    let rows = new Set(g.keys()), cols = new Set(g[0].keys()), n = 0;
    while (rows.size || cols.size) {
      n++;
      const nextCols = new Set(cols), nextRows = new Set();
      for (const y of rows) { const out = solveLine(clues.rows[y], g[y]); if (!out) return -1; out.forEach((v, x) => { if (v !== g[y][x]) { g[y][x] = v; nextCols.add(x); } }); }
      for (const x of nextCols) { const col = g.map((r) => r[x]); const out = solveLine(clues.cols[x], col); if (!out) return -1; out.forEach((v, y) => { if (v !== col[y]) { g[y][x] = v; nextRows.add(y); } }); }
      rows = nextRows; cols = new Set();
    }
    return n;
  }

  // Features used by the study: step counts by kind, the share of cells decided by 'reason' steps,
  // and the longest run of consecutive 'reason' steps (a proxy for chained reasoning).
  function features(grid) {
    const s = steps(cluesOf(grid));
    const cellsBy = { exact: 0, overlap: 0, finish: 0, reason: 0 };
    let chain = 0, longest = 0;
    s.steps.forEach((st) => { cellsBy[st.kind] += st.cells.length; chain = st.kind === 'reason' ? chain + 1 : 0; longest = Math.max(longest, chain); });
    const total = grid.length * grid[0].length;
    return {
      solved: s.solved, steps: s.steps.length, passes: passes(cluesOf(grid)), counts: s.counts,
      reasonShare: +(cellsBy.reason / total).toFixed(3), longestChain: longest,
    };
  }

  const api = { U, E, F, lineClues, cluesOf, solveLine, steps, passes, features, kindOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Deduce = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
