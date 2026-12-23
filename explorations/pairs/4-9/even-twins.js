#!/usr/bin/env node
// Do even pictures' twins stay even? Groups every even n x n picture (each line its own k, as in
// even.js) by its clues, and counts how many share their clues with ANOTHER EVEN picture. Compare
// with even-N.json's ambiguous count (twins of any kind). Usage: node even-twins.js <n>
'use strict';
const n = Number(process.argv[2] || 5), FULL = (1 << n) - 1;
const bit = (m, i) => (m >> (((i % n) + n) % n)) & 1;
function balanced(m) { for (let len = 1; len < n; len++) { let lo = Infinity, hi = -Infinity; for (let s = 0; s < n; s++) { let c = 0; for (let i = 0; i < len; i++) c += bit(m, s + i); lo = Math.min(lo, c); hi = Math.max(hi, c); } if (hi - lo > 1) return false; } return true; }
const clue = (m) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
const even = []; for (let m = 0; m <= FULL; m++) if (balanced(m)) even.push(m);
const okPrefix = Array.from({ length: n + 1 }, (_, y) => { const s = new Set(); even.forEach((m) => s.add(m & ((1 << y) - 1))); return s; });
const groups = new Map(), rows = [];
function rec(y) {
  if (y === n) {
    const cols = []; for (let x = 0; x < n; x++) { let c = 0; for (let i = 0; i < n; i++) c |= ((rows[i] >> x) & 1) << i; cols.push(c); }
    const key = rows.map(clue).join('|') + '/' + cols.map(clue).join('|');
    groups.set(key, (groups.get(key) || 0) + 1); return;
  }
  for (const r of even) { rows[y] = r; let ok = true; for (let x = 0; x < n && ok; x++) { let c = 0; for (let i = 0; i <= y; i++) c |= ((rows[i] >> x) & 1) << i; if (!okPrefix[y + 1].has(c)) ok = false; } if (ok) rec(y + 1); }
}
rec(0);
// second pass: the pictures alone in their even group whose twins are all uneven, by ink, with examples
const S = require('../../puzzles/measurements/solver.js');
const onlyUneven = { byInk: {}, examples: [] };
let pass2 = true;
function rec2(y) {
  if (y === n) {
    const cols = []; for (let x = 0; x < n; x++) { let c = 0; for (let i = 0; i < n; i++) c |= ((rows[i] >> x) & 1) << i; cols.push(c); }
    if (groups.get(rows.map(clue).join('|') + '/' + cols.map(clue).join('|')) !== 1) return;
    const g = rows.map((r) => Array.from({ length: n }, (_, x) => (r >> x) & 1)), cl = S.cluesOf(g);
    const c = S.countSolutions(cl, null, { limit: 2, maxNodes: 1e6 });
    if (c.count < 2) return;
    const ink = g.flat().reduce((a, b) => a + b, 0); onlyUneven.byInk[ink] = (onlyUneven.byInk[ink] || 0) + 1;
    if (onlyUneven.examples.length < 6) { const t = c.solutions.find((s) => s.some((r, yy) => r.some((v, xx) => v !== g[yy][xx]))); onlyUneven.examples.push({ picture: g.map((r) => r.join('')), twin: t.map((r) => r.join('')) }); }
    return;
  }
  for (const r of even) { rows[y] = r; let ok = true; for (let x = 0; x < n && ok; x++) { let c = 0; for (let i = 0; i <= y; i++) c |= ((rows[i] >> x) & 1) << i; if (!okPrefix[y + 1].has(c)) ok = false; } if (ok) rec2(y + 1); }
}
rec2(0);
let shared = 0, biggest = 0; for (const c of groups.values()) { if (c > 1) shared += c; biggest = Math.max(biggest, c); }
const e = require(`./even-${n}.json`);
const out = { size: n, evenPictures: e.pictures, ambiguous: e.ambiguous, twinIsEven: shared, twinOnlyUneven: e.ambiguous - shared, biggestEvenFamily: biggest, onlyUneven };
console.log(JSON.stringify(out));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `even-twins-${n}.json`), JSON.stringify(out, null, 1) + '\n');
