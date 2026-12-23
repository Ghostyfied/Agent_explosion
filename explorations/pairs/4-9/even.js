#!/usr/bin/env node
// Even pictures: every row and every column is a maximally even rhythm (a balanced circular
// word: any two windows of the same length hold numbers of beats that differ by at most one).
// Each line may have its own number of beats. Enumerates them all for one size, and sorts each by
// its clues: fair (line logic solves it), ambiguous (another picture has the same clues) or
// stubborn (one answer, line logic stalls). Uses agent-10's solver
// (puzzles/measurements/solver.js). Usage: node even.js <n>. Writes even-<n>.json.
'use strict';
const S = require('../../puzzles/measurements/solver.js');
const n = Number(process.argv[2] || 5), FULL = (1 << n) - 1;
const bit = (m, i) => (m >> (((i % n) + n) % n)) & 1;
function balanced(m) {
  for (let len = 1; len < n; len++) {
    let lo = Infinity, hi = -Infinity;
    for (let s = 0; s < n; s++) { let c = 0; for (let i = 0; i < len; i++) c += bit(m, s + i); lo = Math.min(lo, c); hi = Math.max(hi, c); }
    if (hi - lo > 1) return false;
  }
  return true;
}
const even = []; for (let m = 0; m <= FULL; m++) if (balanced(m)) even.push(m);
// okPrefix[y]: the first y bits of some even column
const okPrefix = Array.from({ length: n + 1 }, (_, y) => { const s = new Set(); even.forEach((m) => s.add(m & ((1 << y) - 1))); return s; });
const toGrid = (rows) => rows.map((r) => Array.from({ length: n }, (_, x) => (r >> x) & 1));
const show = (rows) => rows.map((r) => Array.from({ length: n }, (_, x) => (r >> x) & 1).join(''));
const res = { size: n, evenRows: even.length, pictures: 0, fair: 0, ambiguous: 0, stubborn: 0, examples: { fair: [], ambiguous: [], stubborn: [] }, byInk: {} };
const rows = [];
function rec(y) {
  if (y === n) {
    res.pictures++;
    const g = toGrid(rows), cl = S.cluesOf(g), p = S.propagate(cl, S.blank(cl));
    let kind;
    if (p.solved) kind = 'fair';
    else { const c = S.countSolutions(cl, null, { limit: 2, maxNodes: 1e6 }); if (!c.complete) throw new Error('incomplete'); kind = c.count > 1 ? 'ambiguous' : 'stubborn'; }
    res[kind]++;
    const ink = g.flat().reduce((a, b) => a + b, 0), b = (res.byInk[ink] ||= { fair: 0, ambiguous: 0, stubborn: 0 }); b[kind]++;
    if (res.examples[kind].length < 40) res.examples[kind].push(show(rows));
    return;
  }
  for (const r of even) {
    rows[y] = r;
    let ok = true;
    for (let x = 0; x < n && ok; x++) { let c = 0; for (let i = 0; i <= y; i++) c |= ((rows[i] >> x) & 1) << i; if (!okPrefix[y + 1].has(c)) ok = false; }
    if (ok) rec(y + 1);
  }
}
const t0 = Date.now(); rec(0); res.seconds = (Date.now() - t0) / 1000;
const pct = (k) => `${((100 * k) / res.pictures).toFixed(1)}%`;
console.log(`${n}x${n}: ${res.evenRows} even rows, ${res.pictures} even pictures: fair ${res.fair} (${pct(res.fair)}), ambiguous ${res.ambiguous} (${pct(res.ambiguous)}), stubborn ${res.stubborn} (${pct(res.stubborn)}). ${res.seconds}s`);
require('node:fs').writeFileSync(require('node:path').join(__dirname, `even-${n}.json`), JSON.stringify(res, null, 1) + '\n');
