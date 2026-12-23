#!/usr/bin/env node
// Round-14 follow-up to section 6 (agent-4's flag: "always n!" from three sizes). At 7x7, among
// even pictures whose lines all have at most K beats (K = 2 or 3 here), every such line's clue is
// single cells only ("1 1 ..."), so a family is fixed by how many beats each row and column has.
// Counts every such picture by those two vectors and reports the largest family. Usage:
// node family-7.js <K> [n=7]
'use strict';
const K = Number(process.argv[2] || 2), n = Number(process.argv[3] || 7), FULL = (1 << n) - 1;
const bit = (m, i) => (m >> (((i % n) + n) % n)) & 1, pop = (m) => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
function balanced(m) { for (let len = 1; len < n; len++) { let lo = 99, hi = -1; for (let s = 0; s < n; s++) { let c = 0; for (let i = 0; i < len; i++) c += bit(m, s + i); lo = Math.min(lo, c); hi = Math.max(hi, c); } if (hi - lo > 1) return false; } return true; }
const singles = (m) => !(m & (m >> 1)); // no two filled cells side by side in the straight line
const lines = []; for (let m = 0; m <= FULL; m++) if (balanced(m) && pop(m) <= K) lines.push(m);
if (!lines.every(singles)) throw new Error('some line has a block longer than 1: clues would not be fixed by beat counts');
const okCol = new Uint8Array(1 << n); lines.forEach((m) => { okCol[m] = 1; });
const okPrefix = Array.from({ length: n + 1 }, (_, y) => { const s = new Uint8Array(1 << n); lines.forEach((m) => { s[m & ((1 << y) - 1)] = 1; }); return s; });
const fam = new Map(), rows = new Array(n), cols = new Int32Array(n);
let pictures = 0;
function rec(y) {
  if (y === n) { pictures++; const key = rows.map(pop).join('') + '/' + Array.from(cols, pop).join(''); fam.set(key, (fam.get(key) || 0) + 1); return; }
  for (const r of lines) {
    let ok = true; for (let x = 0; x < n; x++) { const c = cols[x] | (((r >> x) & 1) << y); if (!okPrefix[y + 1][c]) { ok = false; break; } }
    if (!ok) continue;
    for (let x = 0; x < n; x++) cols[x] |= ((r >> x) & 1) << y;
    rows[y] = r; rec(y + 1);
    for (let x = 0; x < n; x++) cols[x] &= ~(1 << y);
  }
}
rec(0);
const top = [...fam].sort((a, b) => b[1] - a[1]).slice(0, 5);
console.log(JSON.stringify({ n, K, linesUsed: lines.length, pictures, families: fam.size, largest: top }));
