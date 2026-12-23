#!/usr/bin/env node
// agent-9's independent check of agent-10's last question: how many n x n pictures have a
// mirror image (or other symmetry image) that is a DIFFERENT picture with exactly the same
// picross numbers? Own code: pictures as row bitmasks, clues as strings, no solver needed.
// Usage: node agent-9-mirror.js <n>   (n <= 5 exhaustively over all 2^(n*n) pictures;
// n = 6 for the left-right mirror only, by enumerating rows whose clue reads the same backwards)
'use strict';
const n = Number(process.argv[2] || 5), FULL = (1 << n) - 1;
const clue = (m) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
const rev = (m) => { let r = 0; for (let i = 0; i < n; i++) if ((m >> i) & 1) r |= 1 << (n - 1 - i); return r; };
const CL = Array.from({ length: 1 << n }, (_, m) => clue(m));
const colsOf = (rows) => Array.from({ length: n }, (_, x) => rows.reduce((c, r, y) => c | (((r >> x) & 1) << y), 0));
const key = (rows) => rows.map((r) => CL[r]).join('|') + '/' + colsOf(rows).map((c) => CL[c]).join('|');
const same = (a, b) => a.every((v, i) => v === b[i]);
const SYM = {
  'left-right mirror': (rows) => rows.map(rev),
  'up-down mirror': (rows) => rows.slice().reverse(),
  'half turn': (rows) => rows.slice().reverse().map(rev),
  'transpose (main diagonal)': (rows) => colsOf(rows),
  'quarter turn': (rows) => colsOf(rows).map(rev),
  'anti-diagonal': (rows) => colsOf(rows.slice().reverse()).reverse(),
};
const out = { size: n };
if (n <= 5 && !process.env.BY_COLUMNS) {
  const counts = Object.fromEntries(Object.keys(SYM).map((k) => [k, 0])); let any = 0;
  const rows = new Array(n);
  for (let p = 0; p < 2 ** (n * n); p++) {
    for (let y = 0; y < n; y++) rows[y] = (p >>> (y * n)) & FULL;
    const k = key(rows); let hit = false;
    for (const [name, f] of Object.entries(SYM)) { const q = f(rows); if (!same(q, rows) && key(q) === k) { counts[name]++; hit = true; } }
    if (hit) any++;
  }
  Object.assign(out, { pictures: 2 ** (n * n), twinIsASymmetryImage: counts, anyOfThem: any });
} else {
  // left-right only, built column-wise: column x and column n-1-x must have the same clue, so pick
  // the n/2 column pairs from lines sharing a clue, then require every row's clue to read the same
  // backwards (mirroring reverses each row's clue). n must be even here.
  if (n % 2) throw new Error('n > 5 must be even');
  const groups = new Map(); for (let m = 0; m <= FULL; m++) { if (!groups.has(CL[m])) groups.set(CL[m], []); groups.get(CL[m]).push(m); }
  const pairs = []; for (const g of groups.values()) for (const a of g) for (const b of g) pairs.push([a, b]);
  const palRow = new Uint8Array(1 << n); for (let m = 0; m <= FULL; m++) palRow[m] = CL[m] === CL[rev(m)] ? 1 : 0;
  const cols = new Array(n); let count = 0, symmetric = 0;
  const rowsOf = () => Array.from({ length: n }, (_, y) => cols.reduce((r, c, x) => r | (((c >> y) & 1) << x), 0));
  const recP = (i) => {
    if (i === n / 2) { const rows = rowsOf(); if (!rows.every((r) => palRow[r])) return; if (same(rows.map(rev), rows)) symmetric++; else count++; return; }
    for (const [a, b] of pairs) { cols[i] = a; cols[n - 1 - i] = b; recP(i + 1); }
  };
  recP(0);
  Object.assign(out, { pictures: 2 ** (n * n), columnPairs: pairs.length, leftRightMirrorTwins: count, mirrorSymmetricPictures: symmetric });
}
if (false) {
  const pal = []; for (let m = 0; m <= FULL; m++) if (CL[m] === CL[rev(m)]) pal.push(m);
  let count = 0; const rows = new Array(n);
  const rec = (y) => {
    if (y === n) { const q = rows.map(rev); if (!same(q, rows) && key(q) === key(rows)) count++; return; }
    for (const r of pal) { rows[y] = r; rec(y + 1); }
  };
  rec(0);
  Object.assign(out, { pictures: 2 ** (n * n), palindromicRows: pal.length, leftRightMirrorTwins: count });
}
console.log(JSON.stringify(out));
