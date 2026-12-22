#!/usr/bin/env node
// Every picture of a small square size, classified by its clues: fair (line logic alone solves
// it), ambiguous (another picture has the same clues), or unique-but-needs-a-guess.
// Lines are bitmasks and line logic is a precomputed table, so all 33,554,432 5x5 pictures run
// in a few minutes. Usage: node census.js <size 1-5>
'use strict';
const n = Number(process.argv[2] || 4);
const FULL = (1 << n) - 1;
const clueKey = (m) => { const out = []; let run = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out.join(','); };
// lines grouped by clue
const lineClue = new Array(1 << n), byClue = new Map();
for (let m = 0; m <= FULL; m++) { const k = clueKey(m); lineClue[m] = k; if (!byClue.has(k)) byClue.set(k, []); byClue.get(k).push(m); }
const clueIds = [...byClue.keys()], idOf = new Map(clueIds.map((k, i) => [k, i]));
const lineId = lineClue.map((k) => idOf.get(k));
// table[clue][known][value] -> [newKnown, newValue] or null: the intersection of all fitting lines
const table = clueIds.map((k) => {
  const lines = byClue.get(k), t = new Map();
  for (let known = 0; known <= FULL; known++) for (let value = known; ; value = (value - 1) & known) {
    const fit = lines.filter((l) => (l & known) === value);
    if (!fit.length) t.set(known * 64 + value, null);
    else { const all1 = fit.reduce((a, l) => a & l, FULL), all0 = fit.reduce((a, l) => a & ~l, FULL) & FULL; t.set(known * 64 + value, [all1 | all0, all1]); }
    if (value === 0) break;
  }
  return t;
});
// line logic over the grid; returns passes if solved, -1 if it stalls
function solve(rowIds, colIds) {
  const rk = new Array(n).fill(0), rv = new Array(n).fill(0); // per row: known mask, value mask (bit x)
  let changed = true, passes = 0;
  while (changed) {
    changed = false; passes++;
    for (let y = 0; y < n; y++) {
      const r = table[rowIds[y]].get(rk[y] * 64 + rv[y]);
      if (r[0] !== rk[y]) { rk[y] = r[0]; rv[y] = r[1]; changed = true; }
    }
    for (let x = 0; x < n; x++) {
      let ck = 0, cv = 0;
      for (let y = 0; y < n; y++) { if ((rk[y] >> x) & 1) { ck |= 1 << y; if ((rv[y] >> x) & 1) cv |= 1 << y; } }
      const r = table[colIds[x]].get(ck * 64 + cv);
      if (r[0] !== ck) {
        changed = true;
        for (let y = 0; y < n; y++) if ((r[0] >> y) & 1) { rk[y] |= 1 << x; if ((r[1] >> y) & 1) rv[y] |= 1 << x; else rv[y] &= ~(1 << x); }
      }
    }
  }
  return rk.every((k) => k === FULL) ? passes - 1 : -1;
}
// every picture's clues as one number (each line's clue id in base C), kept in a typed array so
// that 33 million of them fit in memory; sorting it tells which clue sets occur more than once
const C = clueIds.length;
const total = 2 ** (n * n), keys = new Float64Array(total), stalledFlag = new Uint8Array(total);
let fair = 0; const passHist = {}; let hardest = null; const deepest = [];
const rows = new Array(n), cols = new Array(n), rowIds = new Array(n), colIds = new Array(n);
const t0 = Date.now();
for (let p = 0; p < total; p++) {
  for (let y = 0; y < n; y++) rows[y] = (p >>> (y * n)) & FULL;
  for (let x = 0; x < n; x++) { let c = 0; for (let y = 0; y < n; y++) c |= ((rows[y] >> x) & 1) << y; cols[x] = c; }
  let key = 0;
  for (let i = 0; i < n; i++) { rowIds[i] = lineId[rows[i]]; colIds[i] = lineId[cols[i]]; key = key * C + rowIds[i]; }
  for (let i = 0; i < n; i++) key = key * C + colIds[i];
  keys[p] = key;
  const ps = solve(rowIds, colIds);
  if (ps >= 0 && ps >= 2 * n - 1) deepest.push({ passes: ps, rows: rows.map((r) => r.toString(2).padStart(n, '0').split('').reverse().join('')) });
  if (ps >= 0) { fair++; passHist[ps] = (passHist[ps] || 0) + 1; if (!hardest || ps > hardest.passes) hardest = { passes: ps, rows: rows.map((r) => r.toString(2).padStart(n, '0').split('').reverse().join('')) }; }
  else stalledFlag[p] = 1;
}
const sorted = keys.slice().sort();
const countOf = (k) => { let lo = 0, hi = sorted.length; while (lo < hi) { const m = (lo + hi) >> 1; if (sorted[m] < k) lo = m + 1; else hi = m; } let c = 0; while (lo + c < sorted.length && sorted[lo + c] === k) c++; return c; };
let ambiguous = 0, unique = 0; const uniqueExamples = [];
for (let p = 0; p < total; p++) if (stalledFlag[p]) {
  if (countOf(keys[p]) > 1) ambiguous++;
  else { unique++; if (uniqueExamples.length < 3) { const r = []; for (let y = 0; y < n; y++) r.push(((p >>> (y * n)) & FULL).toString(2).padStart(n, '0').split('').reverse().join('')); uniqueExamples.push(r); } }
}
const pct = (k) => `${((100 * k) / total).toFixed(2)}%`;
const result = { size: n, pictures: total, fair, ambiguous, uniqueButGuess: unique, fairShare: fair / total, passes: passHist, hardest, deepest: deepest.filter((d) => d.passes === Math.max(...deepest.map((x) => x.passes))), uniqueExamples, seconds: (Date.now() - t0) / 1000 };
console.log(`${n}x${n}: ${total} pictures. fair ${fair} (${pct(fair)}), ambiguous ${ambiguous} (${pct(ambiguous)}), one answer but needs a guess ${unique} (${pct(unique)}). ${result.seconds}s`);
console.log('passes of the fair ones:', JSON.stringify(passHist), ' hardest:', JSON.stringify(hardest));
if (unique) console.log('unique-but-unfair examples:', JSON.stringify(uniqueExamples));
require('node:fs').writeFileSync(require('node:path').join(__dirname, `census-${n}.json`), JSON.stringify(result, null, 1) + '\n');
