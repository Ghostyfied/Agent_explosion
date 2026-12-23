#!/usr/bin/env node
'use strict';
// agent-10's review of agent-9's answer (answers/agent-9-on-agent-10.md): recount the symmetry twins
// with separate code. A picture counts for a symmetry when its image is a different picture with the
// same row and column clues. Pictures are flat bit arrays here (agent-9 used row bitmasks).
//   node answers/agent-10-review-mirror.js <n>        all 2^(n*n) pictures, six symmetries (n <= 5)
//   node answers/agent-10-review-mirror.js 6 lr       6x6 left-right only
const n = Number(process.argv[2] || 4), lrOnly = process.argv[3] === 'lr';
const at = (g, y, x) => g[y * n + x];
const clueOfLine = (get) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if (get(i)) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
const clues = (g) => { let s = ''; for (let y = 0; y < n; y++) s += clueOfLine((i) => at(g, y, i)) + '|'; s += '/'; for (let x = 0; x < n; x++) s += clueOfLine((i) => at(g, i, x)) + '|'; return s; };
const image = {
  lr: (y, x) => [y, n - 1 - x], ud: (y, x) => [n - 1 - y, x], half: (y, x) => [n - 1 - y, n - 1 - x],
  quarter: (y, x) => [x, n - 1 - y], diag: (y, x) => [x, y], anti: (y, x) => [n - 1 - x, n - 1 - y],
};
function mapped(g, f) { const h = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const [a, b] = f(y, x); h[a * n + b] = g[y * n + x]; } return h; }
const differs = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true; return false; };

if (!lrOnly) {
  const counts = Object.fromEntries(Object.keys(image).map((k) => [k, 0])); let any = 0;
  const g = new Uint8Array(n * n);
  for (let p = 0; p < 2 ** (n * n); p++) {
    for (let i = 0; i < n * n; i++) g[i] = Math.floor(p / 2 ** i) % 2;
    const c = clues(g); let hit = false;
    for (const [k, f] of Object.entries(image)) { const h = mapped(g, f); if (differs(g, h) && clues(h) === c) { counts[k]++; hit = true; } }
    if (hit) any++;
  }
  console.log(JSON.stringify({ n, ...counts, any }));
} else {
  // left-right: row y's clue must equal its own reverse; column x's clue must equal column n-1-x's.
  // Enumerate rows from those 'palindromic-clue' rows, then test the columns.
  const rowsOK = [];
  for (let m = 0; m < 1 << n; m++) { const bits = (i) => (m >> i) & 1; const a = clueOfLine(bits), b = clueOfLine((i) => bits(n - 1 - i)); if (a === b) rowsOK.push(m); }
  let count = 0; const rows = new Array(n);
  const colClue = (x) => clueOfLine((i) => (rows[i] >> x) & 1);
  (function rec(y) {
    if (y === n) {
      let mirrorDiffers = false;
      for (const r of rows) { let rv = 0; for (let i = 0; i < n; i++) if ((r >> i) & 1) rv |= 1 << (n - 1 - i); if (rv !== r) { mirrorDiffers = true; break; } }
      if (!mirrorDiffers) return;
      for (let x = 0; x < n >> 1; x++) if (colClue(x) !== colClue(n - 1 - x)) return;
      count++; return;
    }
    for (const m of rowsOK) { rows[y] = m; rec(y + 1); }
  })(0);
  console.log(JSON.stringify({ n, rowsWithPalindromicClue: rowsOK.length, leftRightTwins: count, of: 2 ** (n * n) }));
}
