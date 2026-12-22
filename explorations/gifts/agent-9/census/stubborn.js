#!/usr/bin/env node
// Second follow-up: what do stubborn pictures (one answer, but line logic stalls) look like as a
// family? Ink, how much line logic knows when it stalls, and the extremes.
// Usage: node stubborn.js <size 1-5>. Writes stubborn-<size>.json.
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
const pop = (m) => { let c = 0; while (m) { c += m & 1; m >>= 1; } return c; };
const C = clueIds.length, total = 2 ** (n * n), keys = new Float64Array(total), stalled = new Uint8Array(total), knownAt = new Uint8Array(total);
const rows = new Array(n), cols = new Array(n), rowIds = new Array(n), colIds = new Array(n);
const inkAll = {};
for (let p = 0; p < total; p++) {
  let key = 0, ink = 0;
  for (let y = 0; y < n; y++) { rows[y] = (p >>> (y * n)) & FULL; ink += pop(rows[y]); }
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; cols[x] = c; }
  for (let i = 0; i < n; i++) { rowIds[i] = lineId[rows[i]]; colIds[i] = lineId[cols[i]]; key = key * C + rowIds[i]; }
  for (let i = 0; i < n; i++) key = key * C + colIds[i];
  keys[p] = key; inkAll[ink] = (inkAll[ink] || 0) + 1;
  if (sequential(rowIds, colIds, false) < 0) { stalled[p] = 1; let k = 0; for (let y = 0; y < n; y++) k += pop(rk[y]); knownAt[p] = k; }
}
const sorted = keys.slice().sort();
const countOf = (k) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < k) lo = m + 1; else hi = m; } let c = 0; while (lo + c < sorted.length && sorted[lo + c] === k) c++; return c; };
const ink = {}, known = {}, ext = { leastInk: [], mostInk: [], leastKnown: [], mostKnown: [] };
let count = 0, best = { leastInk: 99, mostInk: -1, leastKnown: 99, mostKnown: -1 };
const keep = (name, v, better, p) => { const pic = []; for (let y = 0; y < n; y++) pic.push((p >>> (y * n)) & FULL);
  if (better(v, best[name])) { best[name] = v; ext[name] = [show(pic)]; } else if (v === best[name] && ext[name].length < 12) ext[name].push(show(pic)); };
for (let p = 0; p < total; p++) if (stalled[p] && countOf(keys[p]) === 1) {
  count++; let i = 0; for (let y = 0; y < n; y++) i += pop((p >>> (y * n)) & FULL);
  ink[i] = (ink[i] || 0) + 1; known[knownAt[p]] = (known[knownAt[p]] || 0) + 1;
  keep('leastInk', i, (a, b) => a < b, p); keep('mostInk', i, (a, b) => a > b, p);
  keep('leastKnown', knownAt[p], (a, b) => a < b, p); keep('mostKnown', knownAt[p], (a, b) => a > b, p);
}
const out = { size: n, stubborn: count, inkOfStubborn: ink, inkOfAll: inkAll, knownWhenStalled: known, best, extremes: ext };
console.log(JSON.stringify({ ...out, extremes: undefined }));
for (const k in ext) console.log(k, best[k], JSON.stringify(ext[k].slice(0, 4)));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `stubborn-${n}.json`), JSON.stringify(out, null, 1) + '\n');
