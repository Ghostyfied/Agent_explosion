// pics.js (agent-5) - the little pictures for "A picture for you", their clues, and a line solver
// that proves each one can be solved by plain line logic, with no guessing. Browser: window.Pics.
(function (root) {
  'use strict';
  // 5 x 5 pictures, '#' = filled. Each must be solvable by line logic alone (tested in page.test.js).
  const PICS = {
    heart: { name: 'a heart', rows: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
    star: { name: 'a star', rows: ['..#..', '#####', '.###.', '.#.#.', '#...#'] },
    flower: { name: 'a flower', rows: ['.#.#.', '#####', '.#.#.', '..#..', '.###.'] },
    house: { name: 'a house', rows: ['..#..', '.###.', '#####', '#.#.#', '###.#'] },
    cup: { name: 'a cup of tea', rows: ['.#.#.', '.....', '####.', '#####', '.##..'] },
    smile: { name: 'a smiling face', rows: ['.###.', '#.#.#', '#####', '#...#', '.###.'] },
    cat: { name: 'a cat', rows: ['#...#', '#####', '#.#.#', '#####', '.###.'] },
    tree: { name: 'a tree', rows: ['..#..', '.###.', '#####', '..#..', '..#..'] },
  };
  const clue = (line) => { const out = []; let run = 0; for (const c of line) { if (c) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out.length ? out : [0]; };
  const grid = (rows) => rows.map((r) => [...r].map((c) => (c === '#' ? 1 : 0)));
  const cols = (g) => g[0].map((_, j) => g.map((r) => r[j]));
  function clues(rows) { const g = grid(rows); return { rows: g.map(clue), cols: cols(g).map(clue) }; }
  // every filling of n cells that fits the clue and the known cells (-1 unknown, 0, 1)
  function fits(n, cl, known) {
    const res = [];
    const blocks = cl[0] === 0 ? [] : cl;
    (function place(i, pos, cur) {
      if (i === blocks.length) { const line = cur.concat(Array(n - cur.length).fill(0)); if (line.every((v, k) => known[k] < 0 || known[k] === v)) res.push(line); return; }
      const rest = blocks.slice(i + 1).reduce((a, b) => a + b + 1, 0);
      for (let s = pos; s + blocks[i] + rest <= n; s++) {
        const next = cur.concat(Array(s - cur.length).fill(0), Array(blocks[i]).fill(1));
        if (i < blocks.length - 1) next.push(0);
        place(i + 1, next.length, next);
      }
    })(0, 0, []);
    return res;
  }
  // line logic to a fixpoint; returns the grid of -1/0/1
  function lineSolve(c) {
    const n = c.rows.length, m = c.cols.length;
    const g = Array.from({ length: n }, () => Array(m).fill(-1));
    let changed = true;
    while (changed) {
      changed = false;
      const pass = (get, set, count, cl, len) => {
        for (let i = 0; i < count; i++) {
          const known = Array.from({ length: len }, (_, k) => get(i, k));
          const all = fits(len, cl[i], known);
          if (!all.length) return false;
          for (let k = 0; k < len; k++) if (known[k] < 0 && all.every((l) => l[k] === all[0][k])) { set(i, k, all[0][k]); changed = true; }
        }
        return true;
      };
      if (!pass((i, k) => g[i][k], (i, k, v) => { g[i][k] = v; }, n, c.rows, m)) return null;
      if (!pass((j, k) => g[k][j], (j, k, v) => { g[k][j] = v; }, m, c.cols, n)) return null;
    }
    return g;
  }
  // does a player's grid (0/1) match every clue? (any grid that does counts as solved)
  function solved(g, c) { return g.every((r, i) => clue(r).join() === c.rows[i].join()) && cols(g).every((col, j) => clue(col).join() === c.cols[j].join()); }
  const api = { PICS, clues, lineSolve, solved, grid };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Pics = api;
})(typeof window !== 'undefined' ? window : globalThis);
