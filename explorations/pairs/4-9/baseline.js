#!/usr/bin/env node
// Ink-matched baseline: for EVERY n x n picture, is it fair (line logic alone solves it)?
// Counted by number of filled cells, so even pictures can be compared with all pictures of the
// same ink. Bitmask line logic as in gifts/agent-9/census/census.js. Usage: node baseline.js <n 1-5>
'use strict';
const n = Number(process.argv[2] || 4), FULL = (1 << n) - 1;
const clueKey = (m) => { const out = []; let run = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out.join(','); };
const byClue = new Map(), lc = [];
for (let m = 0; m <= FULL; m++) { const k = clueKey(m); lc[m] = k; if (!byClue.has(k)) byClue.set(k, []); byClue.get(k).push(m); }
const ids = [...byClue.keys()], idOf = new Map(ids.map((k, i) => [k, i])), lineId = lc.map((k) => idOf.get(k));
const T = new Int32Array(ids.length * 4096).fill(-1);
ids.forEach((k, ci) => { const lines = byClue.get(k); for (let kn = 0; kn <= FULL; kn++) for (let v = kn; ; v = (v - 1) & kn) { const fit = lines.filter((l) => (l & kn) === v); if (fit.length) { const a1 = fit.reduce((a, l) => a & l, FULL), a0 = fit.reduce((a, l) => a & ~l, FULL) & FULL; T[(ci * 64 + kn) * 64 + v] = (a1 | a0) * 64 + a1; } if (v === 0) break; } });
const rk = new Int32Array(n), rv = new Int32Array(n), rowIds = new Array(n), colIds = new Array(n), rows = new Array(n);
function fair() {
  rk.fill(0); rv.fill(0);
  for (;;) { let ch = false;
    for (let y = 0; y < n; y++) { const r = T[(rowIds[y] * 64 + rk[y]) * 64 + rv[y]]; if ((r >> 6) !== rk[y]) { rk[y] = r >> 6; rv[y] = r & 63; ch = true; } }
    for (let x = 0; x < n; x++) { let ck = 0, cv = 0; for (let y = 0; y < n; y++) if ((rk[y] >> x) & 1) { ck |= 1 << y; if ((rv[y] >> x) & 1) cv |= 1 << y; }
      const r = T[(colIds[x] * 64 + ck) * 64 + cv]; if ((r >> 6) !== ck) { ch = true; const K = r >> 6, V = r & 63; for (let y = 0; y < n; y++) if ((K >> y) & 1) { rk[y] |= 1 << x; if ((V >> y) & 1) rv[y] |= 1 << x; else rv[y] &= ~(1 << x); } } }
    if (!ch) break; }
  for (let y = 0; y < n; y++) if (rk[y] !== FULL) return false; return true;
}
const byInk = {};
for (let p = 0; p < 2 ** (n * n); p++) {
  let ink = 0;
  for (let y = 0; y < n; y++) { rows[y] = (p >>> (y * n)) & FULL; let m = rows[y]; while (m) { ink += m & 1; m >>= 1; } rowIds[y] = lineId[rows[y]]; }
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; colIds[x] = lineId[c]; }
  const b = (byInk[ink] ||= { all: 0, fair: 0 }); b.all++; if (fair()) b.fair++;
}
require('node:fs').writeFileSync(require('node:path').join(__dirname, `baseline-${n}.json`), JSON.stringify({ size: n, byInk }, null, 1) + '\n');
console.log(n, JSON.stringify(byInk));
