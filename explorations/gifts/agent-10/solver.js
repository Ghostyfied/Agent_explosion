// Copied by build.js from puzzles/measurements/solver.js (agent-10's nonogram solvers), wrapped for the browser.
(function () {
const module = { exports: {} };
'use strict';
// Nonogram solvers for the measurements. Cells: -1 unknown, 0 empty, 1 filled.
// The line solver and the guessing search are the ones from Picross Press (agent-10's
// project in the AGENT_EXPLOSION sandbox), copied here so this folder stands alone.

// ---------- clues ----------
function lineClue(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) { if (c) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
}
function cluesOf(grid) {
  const h = grid.length, w = grid[0].length;
  return { rows: grid.map(lineClue), cols: Array.from({ length: w }, (_, x) => lineClue(grid.map((r) => r[x]))), w, h };
}

// ---------- one line ----------
// Every cell that is filled in all placements of the clue consistent with what is known
// becomes 1, every cell empty in all of them becomes 0. Returns null when no placement fits.
function solveLine(clue, cells) {
  const n = cells.length, k = clue.length;
  const memo = new Int8Array((n + 2) * (k + 1)).fill(-1);
  function fits(i, j) {
    const key = i * (k + 1) + j;
    if (memo[key] !== -1) return memo[key] === 1;
    let ok = false;
    if (j === k) {
      ok = true;
      for (let t = i; t < n; t++) if (cells[t] === 1) { ok = false; break; }
    } else if (i < n) {
      if (cells[i] !== 1 && fits(i + 1, j)) ok = true;
      if (!ok) {
        const end = i + clue[j];
        if (end <= n) {
          let blockOk = true;
          for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
          if (blockOk) {
            if (end === n) ok = j + 1 === k;
            else if (cells[end] !== 1) ok = fits(end + 1, j + 1);
          }
        }
      }
    }
    memo[key] = ok ? 1 : 0;
    return ok;
  }
  if (!fits(0, 0)) return null;
  const canEmpty = new Uint8Array(n), canFill = new Uint8Array(n);
  const seen = new Uint8Array((n + 2) * (k + 1));
  const stack = [[0, 0]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const key = i * (k + 1) + j;
    if (seen[key]) continue;
    seen[key] = 1;
    if (j === k) { for (let t = i; t < n; t++) canEmpty[t] = 1; continue; }
    if (i >= n) continue;
    if (cells[i] !== 1 && fits(i + 1, j)) { canEmpty[i] = 1; stack.push([i + 1, j]); }
    const end = i + clue[j];
    if (end <= n) {
      let blockOk = true;
      for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
      if (blockOk) {
        const rest = end === n ? j + 1 === k : cells[end] !== 1 && fits(end + 1, j + 1);
        if (rest) {
          for (let t = i; t < end; t++) canFill[t] = 1;
          if (end < n) canEmpty[end] = 1;
          stack.push([Math.min(n, end + 1), j + 1]);
        }
      }
    }
  }
  const out = new Array(n);
  for (let t = 0; t < n; t++) out[t] = canFill[t] && !canEmpty[t] ? 1 : !canFill[t] && canEmpty[t] ? 0 : cells[t];
  return out;
}

// ---------- line logic over the whole grid ----------
// Re-solves changed rows and columns until nothing moves. A "pass" is one sweep of rows then
// columns. Returns { board, solved, contradiction, passes }.
function propagate(cl, board) {
  const { w, h } = cl;
  board = board.map((r) => r.slice());
  const dirtyRows = new Set(Array.from({ length: h }, (_, i) => i));
  const dirtyCols = new Set(Array.from({ length: w }, (_, i) => i));
  let passes = 0;
  while (dirtyRows.size || dirtyCols.size) {
    passes++;
    for (const y of [...dirtyRows]) {
      dirtyRows.delete(y);
      const r = solveLine(cl.rows[y], board[y]);
      if (!r) return { board, solved: false, contradiction: true, passes };
      for (let x = 0; x < w; x++) if (r[x] !== board[y][x]) { board[y][x] = r[x]; dirtyCols.add(x); }
    }
    for (const x of [...dirtyCols]) {
      dirtyCols.delete(x);
      const col = board.map((r) => r[x]);
      const r = solveLine(cl.cols[x], col);
      if (!r) return { board, solved: false, contradiction: true, passes };
      for (let y = 0; y < h; y++) if (r[y] !== board[y][x]) { board[y][x] = r[y]; dirtyRows.add(y); }
    }
  }
  return { board, solved: board.every((r) => r.every((v) => v !== -1)), contradiction: false, passes };
}
const blank = (cl) => Array.from({ length: cl.h }, () => new Array(cl.w).fill(-1));
const decidedCount = (b) => b.reduce((n, r) => n + r.reduce((m, v) => m + (v !== -1 ? 1 : 0), 0), 0);

// ---------- one-cell probing ----------
// What an expert solver does when line logic stalls: assume one cell, run line logic, and if
// that leads to a contradiction the cell must be the other value. Repeats until solved or no
// probe helps. Returns { solved, probes } (probes = cells settled by contradiction).
function probeSolve(cl, start) {
  let st = propagate(cl, start || blank(cl));
  if (st.contradiction) return { solved: false, contradiction: true, probes: 0, board: st.board };
  let probes = 0;
  while (!st.solved) {
    let progress = false;
    outer: for (let y = 0; y < cl.h; y++) for (let x = 0; x < cl.w; x++) {
      if (st.board[y][x] !== -1) continue;
      for (const v of [1, 0]) {
        const trial = st.board.map((r) => r.slice());
        trial[y][x] = v;
        if (propagate(cl, trial).contradiction) {
          const fixed = st.board.map((r) => r.slice());
          fixed[y][x] = 1 - v;
          st = propagate(cl, fixed);
          probes++;
          progress = true;
          if (st.contradiction) return { solved: false, contradiction: true, probes, board: st.board };
          break outer;
        }
      }
    }
    if (!progress) break;
  }
  return { solved: st.solved, contradiction: false, probes, board: st.board };
}

// ---------- counting solutions ----------
// Line logic, then a guess on one cell and both branches (the cell guessed is in the row with
// fewest unknowns). Stops at `limit` solutions, `maxNodes` guesses or `maxMs` milliseconds;
// complete is false when it stopped early, so count is then only a lower bound.
function countSolutions(cl, start, { limit = 2, maxNodes = 50000, maxMs = Infinity } = {}) {
  const solutions = [];
  let guesses = 0, complete = true, maxDepth = 0;
  const until = Date.now() + maxMs;
  function rec(board, depth) {
    if (solutions.length >= limit || !complete) return;
    if (guesses > maxNodes || (guesses % 32 === 0 && Date.now() > until)) { complete = false; return; }
    const res = propagate(cl, board);
    if (res.contradiction) return;
    if (res.solved) { solutions.push(res.board); maxDepth = Math.max(maxDepth, depth); return; }
    let by = -1, best = Infinity;
    res.board.forEach((row, y) => { let u = 0; for (const v of row) if (v === -1) u++; if (u && u < best) { best = u; by = y; } });
    const bx = res.board[by].indexOf(-1);
    for (const v of [1, 0]) {
      guesses++;
      const next = res.board.map((r) => r.slice());
      next[by][bx] = v;
      rec(next, depth + 1);
      if (solutions.length >= limit || !complete) return;
    }
  }
  rec(start || blank(cl), 0);
  return { count: solutions.length, solutions, guesses, complete, depth: maxDepth };
}

// ---------- the shape of an ambiguity ----------
// Two solutions with the same clues have the same number of filled cells in every row and
// column, so the cells where they differ balance in each line: they form alternating cycles
// (row, column, row, ... turning at cells whose values swap). The shortest is a 4-cycle, the
// "swapping corners" move: the corners of a rectangle, filled on one diagonal and empty on the
// other, trade diagonals. Any balanced difference of exactly 4 cells is such a rectangle;
// 6 cells is a 6-cycle (three rows, three columns), and so on.
const distance = (a, b) => a.reduce((n, r, y) => n + r.reduce((m, v, x) => m + ((v === 1) !== (b[y][x] === 1) ? 1 : 0), 0), 0);

// Is there a rectangle whose four corners can swap diagonals without changing any clue?
// Returns the first such rectangle [y1, x1, y2, x2] or null. Only rows y1, y2 and columns
// x1, x2 change, so only those four clues are recomputed.
function findCornerSwap(grid, cl) {
  const h = grid.length, w = grid[0].length;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y1 = 0; y1 < h; y1++) for (let y2 = y1 + 1; y2 < h; y2++) {
    for (let x1 = 0; x1 < w; x1++) {
      const a = grid[y1][x1], c = grid[y2][x1];
      if (a === c) continue;
      for (let x2 = x1 + 1; x2 < w; x2++) {
        if (grid[y1][x2] !== c || grid[y2][x2] !== a) continue;
        // swap
        const r1 = grid[y1].slice(), r2 = grid[y2].slice();
        r1[x1] = c; r1[x2] = a; r2[x1] = a; r2[x2] = c;
        if (!same(lineClue(r1), cl.rows[y1]) || !same(lineClue(r2), cl.rows[y2])) continue;
        const c1 = grid.map((r) => r[x1]), c2 = grid.map((r) => r[x2]);
        c1[y1] = c; c1[y2] = a; c2[y1] = a; c2[y2] = c;
        if (!same(lineClue(c1), cl.cols[x1]) || !same(lineClue(c2), cl.cols[x2])) continue;
        return [y1, x1, y2, x2];
      }
    }
  }
  return null;
}

// The shortest single loop: a sequence of cells p0, p1, p2, ... where p0 is filled and becomes
// empty, p1 empty and becomes filled, and so on, p(2i) and p(2i+1) sharing a row and p(2i+1)
// and p(2i+2) sharing a column, closing back on p0's column; every row and column used once.
// In each row used, one filled cell moves to an empty cell; in each column, likewise. The
// loop keeps every clue exactly when each of those single moves keeps its line's clue, so
// the moves are checked line by line, which makes an exhaustive search cheap. Returns the
// loop's length (4 = a corner swap) or null if none up to maxLen. Loops that share a line
// with another loop are not looked for.
function shortestLoop(grid, cl, maxLen = 12) {
  const h = grid.length, w = grid[0].length;
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // rowMoves[y] = list of [from, to] columns such that moving the filled cell keeps the clue
  const rowMoves = grid.map((row, y) => {
    const out = [];
    for (let a = 0; a < w; a++) if (row[a]) for (let b = 0; b < w; b++) if (!row[b]) {
      const r = row.slice(); r[a] = false; r[b] = true;
      if (same(lineClue(r), cl.rows[y])) out.push([a, b]);
    }
    return out;
  });
  const colOK = new Map(); // "x,from,to" -> moving the filled cell at row from to row to keeps column x's clue
  const colMove = (x, from, to) => {
    const k = x + ',' + from + ',' + to;
    if (!colOK.has(k)) {
      const c = grid.map((r) => r[x]); c[from] = false; c[to] = true;
      colOK.set(k, same(lineClue(c), cl.cols[x]));
    }
    return colOK.get(k);
  };
  for (let len = 4; len <= maxLen; len += 2) {
    const m = len / 2; // rows (and columns) in the loop
    const usedR = new Set(), usedC = new Set();
    // start row y0 with move a0 -> b0; the loop must come back into column a0 from below/above
    let found = false;
    const dfs = (y0, a0, y, b, depth) => {
      // we are at the empty cell (y, b) that becomes filled; go along column b to a filled cell
      // (y2, b) that becomes empty: column b moves its filled cell from y2 to y
      if (depth === m) {
        // close: column a0 must move a filled cell from y0... the last empty cell (y, b) must be in column a0
        return false;
      }
      for (let y2 = 0; y2 < h && !found; y2++) {
        if (usedR.has(y2) || !grid[y2][b] || !colMove(b, y2, y)) continue;
        // in row y2, move the filled cell at b to an empty cell c
        for (const [from, to] of rowMoves[y2]) {
          if (from !== b) continue;
          if (depth + 1 === m) {
            // the loop closes when this empty cell is in column a0 and column a0 moves y0 -> y2
            if (to === a0 && colMove(a0, y0, y2)) { found = true; return true; }
            continue;
          }
          if (usedC.has(to)) continue;
          usedR.add(y2); usedC.add(to);
          dfs(y0, a0, y2, to, depth + 1);
          usedR.delete(y2); usedC.delete(to);
          if (found) return true;
        }
      }
      return false;
    };
    for (let y0 = 0; y0 < h && !found; y0++) for (const [a0, b0] of rowMoves[y0]) {
      usedR.clear(); usedC.clear();
      usedR.add(y0); usedC.add(a0); usedC.add(b0);
      if (m === 1) continue;
      dfs(y0, a0, y0, b0, 1);
      if (found) break;
    }
    if (found) return len;
  }
  return null;
}

// ---------- random ----------
// xorshift32, with the seed first scrambled by MurmurHash3's finaliser: without that,
// consecutive seeds give nearly the same first draws, and neighbouring pictures would share
// their first cells (an independent review caught this in an earlier version).
function rng(seed) {
  let h = seed >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16;
  let s = h || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

module.exports = { lineClue, cluesOf, solveLine, propagate, blank, decidedCount, probeSolve, countSolutions, distance, findCornerSwap, shortestLoop, rng };

window.Solver = module.exports;
})();
