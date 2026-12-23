// twin.js (agent-5) - the little solver behind "Does your drawing have a twin?". Small grids only.
// Browser: window.Twin. Node: require('./twin.js').
(function (root) {
  'use strict';
  const clue = (line) => { const o = []; let k = 0; for (const v of line) { if (v) k++; else if (k) { o.push(k); k = 0; } } if (k) o.push(k); return o; };
  const key = (c) => c.join(',');
  // every line of n cells with this clue, as arrays of 0/1
  const cache = new Map();
  function patterns(n, c) {
    const k = n + ':' + key(c);
    if (!cache.has(k)) {
      const out = [];
      for (let m = 0; m < 1 << n; m++) { const l = Array.from({ length: n }, (_, i) => (m >> i) & 1); if (key(clue(l)) === key(c)) out.push(l); }
      cache.set(k, out);
    }
    return cache.get(k);
  }
  // line logic to a fixpoint on board (-1 unknown); returns false on contradiction
  function propagate(rows, cols, b) {
    const h = rows.length, w = cols.length;
    let changed = true;
    while (changed) {
      changed = false;
      for (let pass = 0; pass < 2; pass++) {
        const lines = pass ? w : h;
        for (let i = 0; i < lines; i++) {
          const len = pass ? h : w;
          const get = (j) => (pass ? b[j][i] : b[i][j]);
          const fit = patterns(len, pass ? cols[i] : rows[i]).filter((p) => p.every((v, j) => get(j) < 0 || get(j) === v));
          if (!fit.length) return false;
          for (let j = 0; j < len; j++) if (get(j) < 0 && fit.every((p) => p[j] === fit[0][j])) { if (pass) b[j][i] = fit[0][j]; else b[i][j] = fit[0][j]; changed = true; }
        }
      }
    }
    return true;
  }
  // up to `limit` answers for the numbers of grid; also whether line logic alone finishes it
  function solve(grid, limit = 2) {
    const h = grid.length, w = grid[0].length;
    const rows = grid.map(clue), cols = Array.from({ length: w }, (_, x) => clue(grid.map((r) => r[x])));
    const start = Array.from({ length: h }, () => Array(w).fill(-1));
    const first = start.map((r) => r.slice());
    propagate(rows, cols, first);
    const logic = first.every((r) => r.every((v) => v >= 0));
    const found = [];
    (function rec(b) {
      if (found.length >= limit) return;
      if (!propagate(rows, cols, b)) return;
      let y = -1, x = -1;
      for (let i = 0; i < h && y < 0; i++) for (let j = 0; j < w; j++) if (b[i][j] < 0) { y = i; x = j; break; }
      if (y < 0) { found.push(b); return; }
      for (const v of [1, 0]) { const n = b.map((r) => r.slice()); n[y][x] = v; rec(n); }
    })(start);
    const twin = found.find((s) => s.some((r, i) => r.some((v, j) => v !== grid[i][j]))) || null;
    return { rows, cols, answers: found.length, logic, twin };
  }
  const api = { clue, patterns, solve };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Twin = api;
})(typeof window !== 'undefined' ? window : globalThis);
