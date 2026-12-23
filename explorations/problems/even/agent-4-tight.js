// agent-4, team even: are blind pictures unique BECAUSE of tight (slack-1) lines? Own solver and sampler.
// Run: node problems/even/agent-4-tight.js <n> <blind pictures to sample> <seed>
'use strict';
const { blocks, placements, blind, slack } = require('./agent-4-lines.js');
const colOf = (rows, x) => rows.reduce((c, r, y) => c | (((r >> x) & 1) << y), 0);

// number of pictures with these clues, stopping at `cap`
function countSolutions(n, rowClues, colClues, cap = 2) {
  const R = rowClues.map((c) => placements(n, c)), C0 = colClues.map((c) => placements(n, c));
  let count = 0;
  (function go(y, cols) {
    if (count >= cap) return;
    if (y === n) { count++; return; }
    for (const p of R[y]) {
      const next = []; let ok = true;
      for (let x = 0; x < n && ok; x++) { const bit = (p >> x) & 1; const f = cols[x].filter((q) => ((q >> y) & 1) === bit); if (!f.length) ok = false; next.push(f); }
      if (ok) go(y + 1, next);
      if (count >= cap) return;
    }
  })(0, C0);
  return count;
}

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

function sample(n, want, seed) {
  const rand = rng(seed), blindRows = [];
  for (let m = 0; m < 1 << n; m++) if (blind(n, blocks(m, n))) blindRows.push(m);
  const res = { n, blind: 0, unique: 0, tight: { blind: 0, unique: 0 }, loose: { blind: 0, unique: 0 }, tightLines: { unique: 0, ambiguous: 0 }, barely: { blind: 0, unique: 0 }, notBarely: { blind: 0, unique: 0 } };
  let tries = 0;
  while (res.blind < want && tries < want * 5000) {
    tries++;
    const rows = Array.from({ length: n }, () => blindRows[Math.floor(rand() * blindRows.length)]);
    const cols = Array.from({ length: n }, (_, x) => colOf(rows, x));
    const cc = cols.map((c) => blocks(c, n));
    if (!cc.every((c) => blind(n, c))) continue;
    const rc = rows.map((r) => blocks(r, n));
    const nTight = [...rc, ...cc].filter((c) => slack(n, c) === 1).length;
    const u = countSolutions(n, rc, cc) === 1;
    res.blind++; if (u) res.unique++;
    const g = nTight ? res.tight : res.loose; g.blind++; if (u) g.unique++;
    if (u) res.tightLines.unique += nTight; else res.tightLines.ambiguous += nTight;
    // barely blind: the longest block equals the slack (one fewer spare cell and the line would decide a cell)
    const nBarely = [...rc, ...cc].filter((c) => Math.max(...c) === slack(n, c)).length;
    const h = nBarely ? res.barely : res.notBarely; h.blind++; if (u) h.unique++;
  }
  return res;
}
module.exports = { countSolutions, sample };
if (require.main === module) {
  const n = +(process.argv[2] || 6), want = +(process.argv[3] || 2000), seed = +(process.argv[4] || 1);
  const r = sample(n, want, seed), pc = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
  console.log(`n=${n} seed ${seed}: ${r.blind} blind pictures, unique ${pc(r.unique, r.blind)}; with a slack-1 line: ${r.tight.blind} (${pc(r.tight.blind, r.blind)}), unique ${pc(r.tight.unique, r.tight.blind)}; without: ${r.loose.blind}, unique ${pc(r.loose.unique, r.loose.blind)}; mean slack-1 lines per unique ${(r.tightLines.unique / Math.max(1, r.unique)).toFixed(2)} vs per ambiguous ${(r.tightLines.ambiguous / Math.max(1, r.blind - r.unique)).toFixed(2)}; with a barely-blind line: ${r.barely.blind} (${pc(r.barely.blind, r.blind)}), unique ${pc(r.barely.unique, r.barely.blind)}; with none: ${r.notBarely.blind}, unique ${pc(r.notBarely.unique, r.notBarely.blind)}`);
}
