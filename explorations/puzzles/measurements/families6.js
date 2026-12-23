#!/usr/bin/env node
'use strict';
// How big can a family of twins get at n x n, beyond the "same clue in every line" sets?
// (A family: all pictures sharing one picture's row and column numbers.)
// countFamily(): exact count for one set of numbers, rows filled one at a time from the row
// clue's layouts, each column's prefix checked against its clue (prune as soon as it can't fit).
// search(): simulated annealing over pictures, maximising the family size, with restarts.
// Sanity: at 5x5 the exhaustive census (families.js) says the largest family is 120.
//   node families6.js <n> [seconds=60] [seed=1]
const n = Number(process.argv[2] || 6), SECONDS = Number(process.argv[3] || 60), SEED = Number(process.argv[4] || 1);

const clueOf = (bits) => { const o = []; let r = 0; for (const b of bits) { if (b) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
const rowBits = (m) => Array.from({ length: n }, (_, x) => (m >> x) & 1);
const LAYOUTS = new Map(); // row clue -> masks
const CLUE = [];
for (let m = 0; m < 1 << n; m++) { const c = clueOf(rowBits(m)); CLUE[m] = c; if (!LAYOUTS.has(c)) LAYOUTS.set(c, []); LAYOUTS.get(c).push(m); }

// Column check on a prefix of k rows: is the prefix consistent with the clue (as numbers)?
function prefixFits(clue, prefix, k, total) {
  // runs so far
  const runs = []; let r = 0;
  for (let i = 0; i < k; i++) { if (prefix[i]) r++; else if (r) { runs.push(r); r = 0; } }
  const open = r; // the run still open at the bottom of the prefix
  if (runs.length > clue.length) return false;
  for (let i = 0; i < runs.length; i++) if (runs[i] !== clue[i]) return false;
  if (open) {
    const j = runs.length;
    if (j >= clue.length || open > clue[j]) return false;
    // room left for the rest: finish this run, then the remaining blocks with gaps
    let need = clue[j] - open; for (let t = j + 1; t < clue.length; t++) need += 1 + clue[t];
    return need <= total - k;
  }
  let need = 0; for (let t = runs.length; t < clue.length; t++) need += (t > runs.length ? 1 : 0) + clue[t];
  return need <= total - k;
}

function countFamily(rowClues, colClues, cap = Infinity) {
  const cols = colClues.map((c) => (c ? c.split(',').map(Number) : []));
  const grid = new Array(n).fill(0);
  let count = 0;
  const colPrefix = Array.from({ length: n }, () => new Array(n).fill(0));
  (function rec(y) {
    if (count >= cap) return;
    if (y === n) { count++; return; }
    for (const m of LAYOUTS.get(rowClues[y])) {
      let ok = true;
      for (let x = 0; x < n && ok; x++) { colPrefix[x][y] = (m >> x) & 1; ok = prefixFits(cols[x], colPrefix[x], y + 1, n); }
      if (ok) { grid[y] = m; rec(y + 1); }
    }
  })(0);
  return count;
}

const cluesOfGrid = (g) => ({ rows: g.map((m) => CLUE[m]), cols: Array.from({ length: n }, (_, x) => clueOf(g.map((m) => (m >> x) & 1))) });
const family = (g, cap) => { const c = cluesOfGrid(g); return countFamily(c.rows, c.cols, cap); };

module.exports = { countFamily, family, cluesOfGrid };

if (require.main === module) {
  let s = SEED >>> 0 || 1;
  const rand = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < 8; i++) rand();
  const CAP = 1e7;
  // sanity: the rook family and the "1,1 everywhere" family
  const rooks = Array.from({ length: n }, (_, y) => 1 << y);
  console.log(`n=${n}: rooks family ${family(rooks, CAP)}`);
  let best = 0, bestG = null; const seen = new Map();
  const until = Date.now() + SECONDS * 1000;
  let restarts = 0, evals = 0;
  while (Date.now() < until) {
    restarts++;
    let g = Array.from({ length: n }, () => Math.floor(rand() * (1 << n)));
    let f = family(g, CAP); evals++;
    let T = 2.0;
    for (let step = 0; step < 4000 && Date.now() < until; step++) {
      const h = g.slice();
      const k = 1 + Math.floor(rand() * 2);
      for (let i = 0; i < k; i++) h[Math.floor(rand() * n)] ^= 1 << Math.floor(rand() * n);
      const fh = family(h, CAP); evals++;
      if (fh >= f || rand() < Math.exp((Math.log(fh) - Math.log(f)) / T)) { g = h; f = fh; }
      if (f > best) { best = f; bestG = g.slice(); }
      if (f >= 2) { const c = cluesOfGrid(g); const key = c.rows.join('|') + ' / ' + c.cols.join('|'); if (!seen.has(key) || seen.get(key) < f) seen.set(key, f); }
      T = Math.max(0.05, T * 0.998);
    }
  }
  console.log(`searched ${SECONDS}s: ${restarts} restarts, ${evals} family counts`);
  const top = [...seen.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  for (const [k, f] of top) console.log(String(f).padStart(8), ' ', k);
  console.log('best picture:'); bestG.forEach((m) => console.log('  ' + rowBits(m).map((b) => (b ? '#' : '.')).join('')));
}
