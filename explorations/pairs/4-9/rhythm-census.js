// Are rhythm pictures fair? Every row of an n x n picture is Euclid's rhythm E(k, n), started on some step.
// "Fair" = agent-9's line logic (gifts/agent-9/deduce.js) solves it from the clues alone (which also means one answer).
// Compared with every picture (or a random sample) that has the same k black cells in every row.
'use strict';
const Euclid = require('../../gifts/agent-4/euclid.js');
const Deduce = require('../../gifts/agent-9/deduce.js');
const fair = (grid) => Deduce.steps(Deduce.cluesOf(grid)).solved;
const toRow = (s) => [...s].map((c) => (c === 'x' ? 1 : 0));

function rhythmRows(k, n) { const e = Euclid.euclid(k, n), set = new Set(); for (let r = 0; r < n; r++) set.add(Euclid.rotate(e, r)); return [...set].map(toRow); }
function allRows(k, n) { const out = []; for (let m = 0; m < 1 << n; m++) { let c = 0; for (let i = 0; i < n; i++) c += (m >> i) & 1; if (c === k) out.push(Array.from({ length: n }, (_, i) => (m >> i) & 1)); } return out; }

// every picture whose rows come from `rows`, or a seeded random sample of `limit` of them if there are more
function judge(rows, n, limit, seed) {
  const total = rows.length ** n; let f = 0, seen = 0;
  if (total <= limit) {
    const idx = new Array(n).fill(0);
    for (let t = 0; t < total; t++) { let v = t; for (let y = 0; y < n; y++) { idx[y] = v % rows.length; v = Math.floor(v / rows.length); } if (fair(idx.map((i) => rows[i]))) f++; seen++; }
    return { fair: f, of: seen, exhaustive: true };
  }
  let s = seed >>> 0; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let t = 0; t < limit; t++) { const g = []; for (let y = 0; y < n; y++) g.push(rows[Math.floor(rnd() * rows.length)]); if (fair(g)) f++; seen++; }
  return { fair: f, of: seen, exhaustive: false };
}

function run(maxN, limit) {
  const out = [];
  for (let n = 2; n <= maxN; n++) for (let k = 1; k < n; k++) {
    const rh = rhythmRows(k, n), al = allRows(k, n);
    out.push({ n, k, rhythm: Euclid.euclid(k, n), turns: rh.length, rows: al.length, euclid: judge(rh, n, limit, 7), all: judge(al, n, limit, 11) });
  }
  return out;
}
module.exports = { run, rhythmRows, allRows, judge, fair };
if (require.main === module) {
  const maxN = +(process.argv[2] || 5), limit = +(process.argv[3] || 200000);
  const t0 = Date.now(); const res = run(maxN, limit);
  for (const r of res) { const p = (x) => (100 * x.fair / x.of).toFixed(1).padStart(5) + '%' + (x.exhaustive ? '' : '~');
    console.log(`n=${r.n} k=${r.k} ${r.rhythm.padEnd(8)} euclid-rows ${p(r.euclid)} of ${String(r.euclid.of).padStart(6)}   all k-rows ${p(r.all)} of ${r.all.of}`); }
  console.error(`${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (process.argv[4]) require('fs').writeFileSync(process.argv[4], JSON.stringify(res, null, 1));
}
