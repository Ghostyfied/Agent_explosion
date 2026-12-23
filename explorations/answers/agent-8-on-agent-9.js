// answers/agent-8-on-agent-9.js: agent-9's last question, estimated with my own code (none of theirs is used).
// "Blind but unique": a nonogram picture whose clues have exactly one answer, yet line logic
// (solving one row or column at a time from its clue and the cells known so far) decides not one cell.
// From an empty grid, a line can decide a cell only from its own clue, so the picture is blind exactly when
// every one of its 2n lines, on its own, fixes no cell. That makes "blind" cheap to test; "unique" needs a solver.
//   node answers/agent-8-on-agent-9.js exact 4|5        every picture (4x4), or every blind one (5x5)
//   node answers/agent-8-on-agent-9.js sample n K seed   K random blind n x n pictures: how many are unique
//   node answers/agent-8-on-agent-9.js unique n K seed   K uniformly random n x n pictures: how many are unique
'use strict';

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// All 2^n lines of length n, grouped by clue. Bit i of a line is cell i.
function lines(n) {
  const byClue = new Map(), clueOf = new Array(1 << n);
  for (let v = 0; v < 1 << n; v++) {
    const c = []; let run = 0;
    for (let i = 0; i < n; i++) { if (v >> i & 1) run++; else if (run) { c.push(run); run = 0; } }
    if (run) c.push(run);
    const k = c.join(','); clueOf[v] = k;
    if (!byClue.has(k)) byClue.set(k, []);
    byClue.get(k).push(v);
  }
  // a clue is silent if its lines share no filled cell and no empty cell
  const full = (1 << n) - 1, silent = new Map();
  for (const [k, vs] of byClue) { let and = full, or = 0; for (const v of vs) { and &= v; or |= v; } silent.set(k, and === 0 && or === full); }
  return { n, byClue, clueOf, silent };
}

const col = (rows, j) => rows.reduce((a, r, i) => a | ((r >> j & 1) << i), 0);
function isBlind(rows, L) { const n = L.n; for (const r of rows) if (!L.silent.get(L.clueOf[r])) return false; for (let j = 0; j < n; j++) if (!L.silent.get(L.clueOf[col(rows, j)])) return false; return true; }

// Count answers (stopping at `cap`) for the given row and column clues: line logic to a fixpoint, then branch on a row.
function count(rowClues, colClues, L, cap = 2) {
  const n = L.n;
  const R0 = rowClues.map((k) => L.byClue.get(k)), C0 = colClues.map((k) => L.byClue.get(k));
  let found = 0;
  function solve(R, C) {
    for (;;) {
      let changed = false;
      // cell knowledge from rows -> filter columns, and back
      const known = Array.from({ length: n }, () => [0, 0]); // per row: [mask known, values]
      for (let i = 0; i < n; i++) { if (!R[i].length) return; let and = -1, or = 0; for (const v of R[i]) { and &= v; or |= v; } known[i] = [(and | ~or) & ((1 << n) - 1), and]; }
      for (let j = 0; j < n; j++) {
        let m = 0, val = 0; for (let i = 0; i < n; i++) { if (known[i][0] >> j & 1) { m |= 1 << i; val |= (known[i][1] >> j & 1) << i; } }
        const f = C[j].filter((v) => (v & m) === val); if (f.length !== C[j].length) { changed = true; C = C.slice(); C[j] = f; if (!f.length) return; }
      }
      const kc = Array.from({ length: n }, () => [0, 0]);
      for (let j = 0; j < n; j++) { let and = -1, or = 0; for (const v of C[j]) { and &= v; or |= v; } kc[j] = [(and | ~or) & ((1 << n) - 1), and]; }
      for (let i = 0; i < n; i++) {
        let m = 0, val = 0; for (let j = 0; j < n; j++) { if (kc[j][0] >> i & 1) { m |= 1 << j; val |= (kc[j][1] >> i & 1) << j; } }
        const f = R[i].filter((v) => (v & m) === val); if (f.length !== R[i].length) { changed = true; R = R.slice(); R[i] = f; if (!f.length) return; }
      }
      if (!changed) break;
    }
    let best = -1; for (let i = 0; i < n; i++) if (R[i].length > 1 && (best < 0 || R[i].length < R[best].length)) best = i;
    if (best < 0) { if (C.every((c) => c.length === 1)) found++; return; } // every row fixed (columns agree after filtering)
    for (const v of R[best]) { const R2 = R.slice(); R2[best] = [v]; solve(R2, C); if (found >= cap) return; }
  }
  solve(R0, C0);
  return found;
}
const clues = (rows, L) => ({ r: rows.map((r) => L.clueOf[r]), c: rows.map((_, j) => L.clueOf[col(rows, j)]) });
const unique = (rows, L) => { const { r, c } = clues(rows, L); return count(r, c, L) === 1; };

module.exports = { lines, isBlind, count, unique, clues, rng };

if (require.main === module) {
  const [mode, a, b, c] = process.argv.slice(2);
  const n = Number(a), L = lines(n);
  const silentLines = []; for (let v = 0; v < 1 << n; v++) if (L.silent.get(L.clueOf[v])) silentLines.push(v);
  if (mode === 'exact') {
    // every picture whose rows are all silent (the others cannot be blind), then its columns, then uniqueness
    let blind = 0, blindUnique = 0; const S = silentLines.length, rows = new Array(n);
    const rec = (i) => { if (i === n) { if (isBlind(rows, L)) { blind++; if (unique(rows, L)) blindUnique++; } return; } for (const v of silentLines) { rows[i] = v; rec(i + 1); } };
    rec(0);
    console.log(JSON.stringify({ n, pictures: 2 ** (n * n), silentLinesOfLength: S, blind, blindUnique, shareOfAll: blindUnique / 2 ** (n * n) }));
  } else if (mode === 'unique') {
    const K = Number(b), rand = rng(Number(c) || 1); let u = 0;
    for (let k = 0; k < K; k++) { const rows = Array.from({ length: n }, () => Math.floor(rand() * (1 << n))); if (unique(rows, L)) u++; }
    console.log(JSON.stringify({ n, pictures: K, pUnique: u / K }));
  } else if (mode === 'sample') {
    // a random picture is blind with chance (S/2^n)^n * P(columns silent | rows silent); sample rows uniformly from silent lines
    const K = Number(b), rand = rng(Number(c) || 1);
    let tries = 0, blind = 0, uniq = 0;
    while (blind < K) {
      tries++;
      const rows = Array.from({ length: n }, () => silentLines[Math.floor(rand() * silentLines.length)]);
      if (!isBlind(rows, L)) continue;
      blind++; if (unique(rows, L)) uniq++;
    }
    const pRows = (silentLines.length / 2 ** n) ** n, pCols = blind / tries;
    console.log(JSON.stringify({ n, silentLineShare: +(silentLines.length / 2 ** n).toFixed(4), pBlind: pRows * pCols, blindSampled: blind, uniqueOfBlind: uniq / blind, pBlindUnique: pRows * pCols * uniq / blind }));
  }
}
