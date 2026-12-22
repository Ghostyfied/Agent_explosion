#!/usr/bin/env node
// Follow-up to census.js: does "how many passes" depend on reading order? For every fair picture
// of one size, count line-logic work three ways:
//   rows-first  : sweep all rows, then all columns, repeat (what census.js does); passes
//   cols-first  : the same with columns first
//   together    : every row and column looks at the same grid state, all changes land at once
//                 (no order at all); rounds
// Usage: node order.js <size 1-5>. Writes order-<size>.json.
'use strict';
const n = Number(process.argv[2] || 4);
const FULL = (1 << n) - 1;
const clueKey = (m) => { const out = []; let run = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out.join(','); };
const byClue = new Map(), lineClue = [];
for (let m = 0; m <= FULL; m++) { const k = clueKey(m); lineClue[m] = k; if (!byClue.has(k)) byClue.set(k, []); byClue.get(k).push(m); }
const clueIds = [...byClue.keys()], idOf = new Map(clueIds.map((k, i) => [k, i]));
const lineId = lineClue.map((k) => idOf.get(k));
// flat table: T[(clue*64 + known)*64 + value] = newKnown*64 + newValue (or -1 if contradictory)
const T = new Int32Array(clueIds.length * 64 * 64).fill(-1);
clueIds.forEach((k, ci) => {
  const lines = byClue.get(k);
  for (let known = 0; known <= FULL; known++) for (let value = known; ; value = (value - 1) & known) {
    const fit = lines.filter((l) => (l & known) === value);
    if (fit.length) { const a1 = fit.reduce((a, l) => a & l, FULL), a0 = fit.reduce((a, l) => a & ~l, FULL) & FULL; T[(ci * 64 + known) * 64 + value] = (a1 | a0) * 64 + a1; }
    if (value === 0) break;
  }
});
const rk = new Int32Array(n), rv = new Int32Array(n), nk = new Int32Array(n), nv = new Int32Array(n);
function colOf(x, K, V) { let ck = 0, cv = 0; for (let y = 0; y < n; y++) if ((K[y] >> x) & 1) { ck |= 1 << y; if ((V[y] >> x) & 1) cv |= 1 << y; } return [ck, cv]; }
function setCol(x, r, K, V) { const k = r >> 6, v = r & 63; for (let y = 0; y < n; y++) if ((k >> y) & 1) { K[y] |= 1 << x; if ((v >> y) & 1) V[y] |= 1 << x; else V[y] &= ~(1 << x); } }
// sequential sweeps; colsFirst swaps the order. Returns passes, or -1 if it stalls
function sequential(rowIds, colIds, colsFirst) {
  rk.fill(0); rv.fill(0); let passes = 0;
  for (;;) {
    let changed = false;
    const doRows = () => { for (let y = 0; y < n; y++) { const r = T[(rowIds[y] * 64 + rk[y]) * 64 + rv[y]]; if ((r >> 6) !== rk[y]) { rk[y] = r >> 6; rv[y] = r & 63; changed = true; } } };
    const doCols = () => { for (let x = 0; x < n; x++) { const [ck, cv] = colOf(x, rk, rv); const r = T[(colIds[x] * 64 + ck) * 64 + cv]; if ((r >> 6) !== ck) { setCol(x, r, rk, rv); changed = true; } } };
    if (colsFirst) { doCols(); doRows(); } else { doRows(); doCols(); }
    if (!changed) break; passes++;
  }
  for (let y = 0; y < n; y++) if (rk[y] !== FULL) return -1;
  return passes;
}
function together(rowIds, colIds) {
  rk.fill(0); rv.fill(0); let rounds = 0;
  for (;;) {
    nk.set(rk); nv.set(rv); let changed = false;
    for (let y = 0; y < n; y++) { const r = T[(rowIds[y] * 64 + rk[y]) * 64 + rv[y]]; if ((r >> 6) !== rk[y]) { nk[y] |= r >> 6; nv[y] = (nv[y] & ~(r >> 6)) | (r & 63); changed = true; } }
    for (let x = 0; x < n; x++) { const [ck, cv] = colOf(x, rk, rv); const r = T[(colIds[x] * 64 + ck) * 64 + cv]; if ((r >> 6) !== ck) { setCol(x, r, nk, nv); changed = true; } }
    if (!changed) break; rk.set(nk); rv.set(nv); rounds++;
  }
  for (let y = 0; y < n; y++) if (rk[y] !== FULL) return -1;
  return rounds;
}
const show = (rows) => rows.map((r) => r.toString(2).padStart(n, '0').split('').reverse().join(''));
const total = 2 ** (n * n), rows = new Array(n), cols = new Array(n), rowIds = new Array(n), colIds = new Array(n);
const hist = { rowsFirst: {}, colsFirst: {}, together: {} }, deepest = { rowsFirst: [], colsFirst: [], together: [] };
let fair = 0, disagree = 0, maxGap = 0;
const add = (name, v, p) => { hist[name][v] = (hist[name][v] || 0) + 1; const d = deepest[name]; if (!d.length || v > d[0].v) deepest[name] = [{ v, rows: show(p) }]; else if (v === d[0].v) d.push({ v, rows: show(p) }); };
const t0 = Date.now();
for (let p = 0; p < total; p++) {
  for (let y = 0; y < n; y++) rows[y] = (p >>> (y * n)) & FULL;
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; cols[x] = c; }
  for (let i = 0; i < n; i++) { rowIds[i] = lineId[rows[i]]; colIds[i] = lineId[cols[i]]; }
  const a = sequential(rowIds, colIds, false);
  const b = sequential(rowIds, colIds, true), c = together(rowIds, colIds);
  if ((a < 0) !== (b < 0) || (a < 0) !== (c < 0)) throw new Error('fairness depends on order?! ' + show(rows));
  if (a < 0) continue;
  fair++; if (a !== b) disagree++; maxGap = Math.max(maxGap, Math.abs(a - b));
  add('rowsFirst', a, rows); add('colsFirst', b, rows); add('together', c, rows);
}
const out = { size: n, fair, rowsFirstColsFirstDisagree: disagree, maxGap, hist, deepest: Object.fromEntries(Object.entries(deepest).map(([k, d]) => [k, { value: d[0] && d[0].v, count: d.length, examples: d.slice(0, 8).map((e) => e.rows) }])), seconds: (Date.now() - t0) / 1000 };
console.log(JSON.stringify(out, null, 1));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `order-${n}.json`), JSON.stringify(out, null, 1) + '\n');
