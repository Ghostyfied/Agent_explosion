#!/usr/bin/env node
// Round-12 follow-up: why is the number of undecided cells, where line logic stalls on a stubborn
// picture, even 82% of the time? Records, for every stubborn 5x5 stall, how many undecided cells
// each row and each column holds. Usage: node parity.js <size>. Writes parity-<size>.json.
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


const pop = (m) => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
const C = clueIds.length, total = 2 ** (n * n), keys = new Float64Array(total), stalled = new Uint8Array(total);
const rows = new Array(n), cols = new Array(n), rowIds = new Array(n), colIds = new Array(n);
const undecRows = new Uint32Array(total); // per stalled picture: row undecided counts packed 3 bits each
const undecCols = new Uint32Array(total);
const KN = new Uint32Array(total), VA = new Uint32Array(total); // the stalled board: known mask and value mask, rows packed n bits each
for (let p = 0; p < total; p++) {
  let key = 0;
  for (let y = 0; y < n; y++) rows[y] = (p >>> (y * n)) & FULL;
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; cols[x] = c; }
  for (let i = 0; i < n; i++) { rowIds[i] = lineId[rows[i]]; colIds[i] = lineId[cols[i]]; key = key * C + rowIds[i]; }
  for (let i = 0; i < n; i++) key = key * C + colIds[i];
  keys[p] = key;
  if (sequential(rowIds, colIds, false) < 0) {
    stalled[p] = 1; let r = 0, c = 0;
    for (let y = 0; y < n; y++) r |= (n - pop(rk[y])) << (3 * y);
    for (let x = 0; x < n; x++) { let u = 0; for (let y = 0; y < n; y++) if (!((rk[y] >> x) & 1)) u++; c |= u << (3 * x); }
    undecRows[p] = r; undecCols[p] = c;
    let kk = 0, vv = 0; for (let y = 0; y < n; y++) { kk |= rk[y] << (n * y); vv |= rv[y] << (n * y); } KN[p] = kk >>> 0; VA[p] = vv >>> 0;
  }
}
const sorted = keys.slice().sort();
const countOf = (k) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < k) lo = m + 1; else hi = m; } let c = 0; while (lo + c < sorted.length && sorted[lo + c] === k) c++; return c; };
const res = { size: n, stubborn: 0, totalEven: 0, lineCounts: {}, minLine: {}, allRowsEven: 0, allLinesEven: 0, oddTotalHasOddRow: 0, oddTotals: 0, perLinePattern: {} };
for (const label of ['stubborn', 'ambiguous']) res[label] = { pictures: 0, totalEven: 0, allLinesEven: 0, lineCounts: {}, anyLineOne: 0, byFillings: {} };
// how many whole lines fit a clue and agree with a line's known cells
const linesOf = new Map(); for (let m = 0; m <= FULL; m++) { const id = lineId[m]; if (!linesOf.has(id)) linesOf.set(id, []); linesOf.get(id).push(m); }
const fillings = (id, known, value) => { let c = 0; for (const l of linesOf.get(id)) if ((l & known) === value) c++; return c; };
for (let p = 0; p < total; p++) if (stalled[p]) {
  const label = countOf(keys[p]) > 1 ? 'ambiguous' : 'stubborn', R = res[label];
  R.pictures++;
  let tot = 0, allEven = true, one = false;
  for (let side = 0; side < 2; side++) for (let i = 0; i < n; i++) {
    const packed = side === 0 ? undecRows[p] : undecCols[p], u = (packed >> (3 * i)) & 7; if (side === 0) tot += u;
    if (u) { R.lineCounts[u] = (R.lineCounts[u] || 0) + 1; if (u % 2) allEven = false; if (u === 1) one = true; }
  }
  // each undecided line: how many fillings fit, and is its number of undecided cells even?
  const K = KN[p], V = VA[p];
  for (let y = 0; y < n; y++) { rows[y] = (p >>> (y * n)) & FULL; }
  for (let i = 0; i < n; i++) {
    for (const side of [0, 1]) {
      let km = 0, vm = 0, line = 0;
      for (let j = 0; j < n; j++) { const y = side ? j : i, x = side ? i : j, b = y * n + x; if ((K >>> b) & 1) { km |= 1 << j; if ((V >>> b) & 1) vm |= 1 << j; } if ((p >>> b) & 1) line |= 1 << j; }
      const u = n - pop(km); if (!u) continue;
      const f = fillings(lineId[line], km, vm), key = f > 3 ? '4+' : String(f), e = (R.byFillings[key] ||= { lines: 0, evenUndecided: 0 }); e.lines++; if (u % 2 === 0) e.evenUndecided++;
    }
  }
  if (tot % 2 === 0) R.totalEven++; if (allEven) R.allLinesEven++; if (one) R.anyLineOne++;
}
for (const k of ['stubborn', 'ambiguous']) delete res[k].perLinePattern;
console.log(JSON.stringify({ stubborn: res.stubborn, ambiguous: res.ambiguous }));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `parity-${n}.json`), JSON.stringify({ size: n, stubborn: res.stubborn, ambiguous: res.ambiguous }, null, 1) + '\n');
