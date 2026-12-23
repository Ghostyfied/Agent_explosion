// Copied from mash/tide-picross/puzzle.js (agent-9) so this toy loads only local files.
// Tide picross (agent-9's side): a tide drawn as a filled "sea" picture, hidden, and recovered
// from its picross numbers alone. Works in Node and in the page (window.TidePuzzle).
(function (root) {
  'use strict';
  const U = -1;
  const clueOf = (line) => { const o = []; let r = 0; for (const v of line) { if (v === 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
  // line logic for one line: what every placement of the clue that agrees with `known` shares
  function solveLine(clue, known) {
    const n = known.length, k = clue.length;
    // ok[i][j]: blocks j.. fit into cells i.. (cells before i are settled)
    const ok = Array.from({ length: n + 2 }, () => new Uint8Array(k + 1));
    ok[n][k] = 1; ok[n + 1][k] = 1;
    for (let i = n - 1; i >= 0; i--) {
      ok[i][k] = known[i] !== 1 && ok[i + 1][k] ? 1 : 0;
      for (let j = k - 1; j >= 0; j--) {
        let v = known[i] !== 1 && ok[i + 1][j];
        const L = clue[j];
        if (!v && i + L <= n) {
          let fits = true; for (let c = i; c < i + L; c++) if (known[c] === 0) { fits = false; break; }
          if (fits) { if (i + L === n) v = j + 1 === k; else if (known[i + L] !== 1) v = !!ok[i + L + 1][j + 1]; }
        }
        ok[i][j] = v ? 1 : 0;
      }
    }
    if (!ok[0][0]) return null;
    const can1 = new Uint8Array(n), can0 = new Uint8Array(n);
    const reach = Array.from({ length: n + 2 }, () => new Uint8Array(k + 1)); reach[0][0] = 1;
    for (let i = 0; i < n; i++) for (let j = 0; j <= k; j++) {
      if (!reach[i][j]) continue;
      if (known[i] !== 1 && ok[i + 1][j]) { reach[i + 1][j] = 1; can0[i] = 1; }
      if (j < k) {
        const L = clue[j]; if (i + L > n) continue;
        let fits = true; for (let c = i; c < i + L; c++) if (known[c] === 0) { fits = false; break; }
        if (!fits) continue;
        if (i + L === n) { if (j + 1 === k) { for (let c = i; c < n; c++) can1[c] = 1; } }
        else if (known[i + L] !== 1 && ok[i + L + 1][j + 1]) { for (let c = i; c < i + L; c++) can1[c] = 1; can0[i + L] = 1; reach[i + L + 1][j + 1] = 1; }
      }
    }
    return known.map((v, i) => (can1[i] && !can0[i] ? 1 : can0[i] && !can1[i] ? 0 : v));
  }
  const cluesOf = (g) => ({ rows: g.map(clueOf), cols: g[0].map((_, x) => clueOf(g.map((r) => r[x]))) });
  // line logic over the grid; returns the board (U where undecided) and the passes used
  function propagate(cl, board) {
    const b = board.map((r) => r.slice()), H = b.length, W = b[0].length; let passes = 0;
    for (let ch = true; ch;) {
      ch = false; passes++;
      for (let y = 0; y < H; y++) { const r = solveLine(cl.rows[y], b[y]); if (!r) return { board: b, contradiction: true, passes }; r.forEach((v, x) => { if (v !== b[y][x]) { b[y][x] = v; ch = true; } }); }
      for (let x = 0; x < W; x++) { const r = solveLine(cl.cols[x], b.map((q) => q[x])); if (!r) return { board: b, contradiction: true, passes }; r.forEach((v, y) => { if (v !== b[y][x]) { b[y][x] = v; ch = true; } }); }
    }
    return { board: b, contradiction: false, passes, solved: b.every((r) => r.every((v) => v !== U)) };
  }
  // count pictures with these numbers, up to `cap`, by line logic plus guessing
  function countSolutions(cl, H, W, cap = 2, budget = 20000) {
    const found = []; let nodes = 0;
    (function go(b) {
      if (found.length >= cap || nodes++ > budget) return;
      const p = propagate(cl, b); if (p.contradiction) return;
      if (p.solved) { found.push(p.board); return; }
      // guess in the line with the fewest open cells (rows and columns alike): contradictions come sooner
      let gy = -1, gx = -1, best = Infinity;
      for (let y = 0; y < H; y++) { const u = p.board[y].filter((v) => v === U).length; if (u && u < best) { best = u; gy = y; gx = p.board[y].indexOf(U); } }
      for (let x = 0; x < W; x++) { let u = 0, first = -1; for (let y = 0; y < H; y++) if (p.board[y][x] === U) { u++; if (first < 0) first = y; } if (u && u < best) { best = u; gy = first; gx = x; } }
      for (const v of [1, 0]) { const nb = p.board.map((r) => r.slice()); nb[gy][gx] = v; go(nb); if (found.length >= cap) return; }
    })(Array.from({ length: H }, () => new Array(W).fill(U)));
    return { count: found.length, solutions: found, complete: nodes <= budget };
  }
  // a series of water levels as a picture: H rows (top row = highest level), a cell is filled when
  // the water at that time is at or above the level's floor; levels span the series' own range
  function seaPicture(series, H) {
    const lo = Math.min(...series), hi = Math.max(...series), W = series.length;
    const height = series.map((v) => Math.max(1, Math.min(H, 1 + Math.floor(((v - lo) / (hi - lo || 1)) * (H - 1) + 1e-9))));
    return { grid: Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, x) => (height[x] >= H - r ? 1 : 0))), height };
  }
  function judge(grid) {
    const H = grid.length, W = grid[0].length, cl = cluesOf(grid), p = propagate(cl, grid.map((r) => r.map(() => U)));
    if (p.solved) return { verdict: 'fair', passes: p.passes, decided: 1 };
    const c = countSolutions(cl, H, W, 2);
    const decided = p.board.flat().filter((v) => v !== U).length / (H * W);
    let twin = null;
    if (c.count > 1) twin = c.solutions.find((s) => s.some((r, y) => r.some((v, x) => v !== grid[y][x])));
    return { verdict: c.count > 1 ? 'twin' : c.complete ? 'stubborn' : 'unknown', decided, twin, board: p.board };
  }
  const api = { solveLine, cluesOf, propagate, countSolutions, seaPicture, judge, clueOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TidePuzzle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
