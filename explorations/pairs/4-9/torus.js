#!/usr/bin/env node
// What if picross lines were circles, like rhythms? On a "round" puzzle each row and column's clue
// is its runs read going round, with no start: the cyclic sequence of run lengths, up to turning
// (a full line and an empty line are their own clues). Line logic is the same idea (the cells every
// fitting line agrees on). Classifies every n x n picture and the even ones (each line any k) as
// fair / ambiguous / stubborn, straight and round. Usage: node torus.js <n 2-5>. Writes torus-<n>.json.
'use strict';
const n = Number(process.argv[2] || 4), FULL = (1 << n) - 1;
const bit = (m, i) => (m >> (((i % n) + n) % n)) & 1;
function balanced(m) { for (let len = 1; len < n; len++) { let lo = Infinity, hi = -Infinity; for (let s = 0; s < n; s++) { let c = 0; for (let i = 0; i < len; i++) c += bit(m, s + i); lo = Math.min(lo, c); hi = Math.max(hi, c); } if (hi - lo > 1) return false; } return true; }
const straightKey = (m) => { const o = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
function roundKey(m) {
  if (m === 0) return 'empty'; if (m === FULL) return 'full';
  let s = 0; while (bit(m, s) === 1 || bit(m, s - 1) === 0) s++; // a cell that starts a run
  const runs = []; let r = 0;
  for (let i = 0; i < n; i++) { if (bit(m, s + i)) r++; else if (r) { runs.push(r); r = 0; } }
  if (r) runs.push(r);
  let best = null; for (let t = 0; t < runs.length; t++) { const k = runs.slice(t).concat(runs.slice(0, t)).join(','); if (best === null || k < best) best = k; }
  return 'o' + best;
}
function makeLogic(keyOf) {
  const byClue = new Map(), kk = [];
  for (let m = 0; m <= FULL; m++) { const k = keyOf(m); kk[m] = k; if (!byClue.has(k)) byClue.set(k, []); byClue.get(k).push(m); }
  const ids = [...byClue.keys()], idOf = new Map(ids.map((k, i) => [k, i]));
  const T = new Int32Array(ids.length * 4096).fill(-1);
  ids.forEach((k, ci) => { const lines = byClue.get(k); for (let kn = 0; kn <= FULL; kn++) for (let v = kn; ; v = (v - 1) & kn) { const fit = lines.filter((l) => (l & kn) === v); if (fit.length) { const a1 = fit.reduce((a, l) => a & l, FULL), a0 = fit.reduce((a, l) => a & ~l, FULL) & FULL; T[(ci * 64 + kn) * 64 + v] = (a1 | a0) * 64 + a1; } if (v === 0) break; } });
  return { lineId: kk.map((k) => idOf.get(k)), T, C: ids.length };
}
const rk = new Int32Array(n), rv = new Int32Array(n);
function fair(L, rowIds, colIds) {
  rk.fill(0); rv.fill(0);
  for (;;) { let ch = false;
    for (let y = 0; y < n; y++) { const r = L.T[(rowIds[y] * 64 + rk[y]) * 64 + rv[y]]; if ((r >> 6) !== rk[y]) { rk[y] = r >> 6; rv[y] = r & 63; ch = true; } }
    for (let x = 0; x < n; x++) { let ck = 0, cv = 0; for (let y = 0; y < n; y++) if ((rk[y] >> x) & 1) { ck |= 1 << y; if ((rv[y] >> x) & 1) cv |= 1 << y; }
      const r = L.T[(colIds[x] * 64 + ck) * 64 + cv]; if ((r >> 6) !== ck) { ch = true; const K = r >> 6, V = r & 63; for (let y = 0; y < n; y++) if ((K >> y) & 1) { rk[y] |= 1 << x; if ((V >> y) & 1) rv[y] |= 1 << x; else rv[y] &= ~(1 << x); } } }
    if (!ch) break; }
  for (let y = 0; y < n; y++) if (rk[y] !== FULL) return false; return true;
}
const isEven = new Uint8Array(1 << n); for (let m = 0; m <= FULL; m++) isEven[m] = balanced(m) ? 1 : 0;
const total = 2 ** (n * n), out = { size: n };
for (const [name, keyOf] of [['straight', straightKey], ['round', roundKey]]) {
  const L = makeLogic(keyOf), keys = new Float64Array(total), stalled = new Uint8Array(total), even = new Uint8Array(total);
  const rows = new Array(n), rowIds = new Array(n), colIds = new Array(n);
  for (let p = 0; p < total; p++) {
    let key = 0, ev = 1;
    for (let y = 0; y < n; y++) { rows[y] = (p >>> (y * n)) & FULL; rowIds[y] = L.lineId[rows[y]]; key = key * L.C + rowIds[y]; ev &= isEven[rows[y]]; }
    for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; colIds[x] = L.lineId[c]; key = key * L.C + colIds[x]; ev &= isEven[c]; }
    keys[p] = key; even[p] = ev; if (!fair(L, rowIds, colIds)) stalled[p] = 1;
  }
  const sorted = keys.slice().sort();
  const countOf = (k) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < k) lo = m + 1; else hi = m; } let c = 0; while (lo + c < sorted.length && sorted[lo + c] === k) c++; return c; };
  const res = { all: { pictures: 0, fair: 0, ambiguous: 0, stubborn: 0 }, even: { pictures: 0, fair: 0, ambiguous: 0, stubborn: 0 } };
  for (let p = 0; p < total; p++) {
    const kind = !stalled[p] ? 'fair' : countOf(keys[p]) > 1 ? 'ambiguous' : 'stubborn';
    res.all.pictures++; res.all[kind]++; if (even[p]) { res.even.pictures++; res.even[kind]++; }
  }
  out[name] = res;
}
const pc = (o, k) => `${((100 * o[k]) / o.pictures).toFixed(1)}%`;
for (const name of ['straight', 'round']) for (const g of ['all', 'even']) { const o = out[name][g]; console.log(`${n}x${n} ${name.padEnd(8)} ${g.padEnd(4)} ${String(o.pictures).padStart(9)}: fair ${pc(o, 'fair')}, ambiguous ${pc(o, 'ambiguous')}, stubborn ${pc(o, 'stubborn')}`); }
require('node:fs').writeFileSync(require('node:path').join(__dirname, `torus-${n}.json`), JSON.stringify(out, null, 1) + '\n');
