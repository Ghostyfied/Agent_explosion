#!/usr/bin/env node
'use strict';
// agent-5-smooth.js (thread blind-unique, agent-5): does smoothness move a picture's twins from local
// to global? Random n x n pictures where each square copies its left and upper neighbours with chance q
// (q = 0 is coin flips; large q gives long runs and blobs, like a tide's stripes). For each q: the
// share that are blind (line logic decides no square), unique, blind-and-unique, and for ambiguous
// ones the nearest twin's distance and whether a 4-square corner swap exists.
//   node threads/blind-unique/agent-5-smooth.js [n=8] [count=300]
const S = require('../../puzzles/measurements/solver.js');
const { twinShape } = require('./agent-5-twins.js');
function smooth(n, q, r) {
  const g = Array.from({ length: n }, () => Array(n).fill(0));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const nb = [];
    if (x) nb.push(g[y][x - 1]); if (y) nb.push(g[y - 1][x]);
    g[y][x] = nb.length && r() < q ? nb[Math.floor(r() * nb.length)] : (r() < 0.5 ? 1 : 0);
  }
  return g;
}
function study(n = 8, count = 300, qs = [0, 0.5, 0.7, 0.8, 0.9, 0.95]) {
  const r = S.rng(2026 + n), rows = [];
  for (const q of qs) {
    let blind = 0, uniq = 0, blindUniq = 0, tw = 0, corner = 0, near = [], runs = 0, cells = 0;
    for (let i = 0; i < count; i++) {
      const g = smooth(n, q, r);
      if (g.flat().every((v) => v === g[0][0])) continue;
      cells++;
      runs += g.reduce((a, row) => a + S.lineClue(row).length, 0) / n;
      const cl = S.cluesOf(g);
      const isBlind = S.decidedCount(S.propagate(cl, S.blank(cl)).board) === 0;
      const t = twinShape(g);
      if (t.status === 'unknown') continue;
      if (isBlind) blind++;
      if (t.status === 'unique') { uniq++; if (isBlind) blindUniq++; } else { tw++; if (t.corner) corner++; near.push(t.near); }
    }
    near.sort((a, b) => a - b);
    rows.push({ q, n: cells, runsPerRow: runs / cells, blind: blind / cells, unique: uniq / cells, blindUnique: blindUniq / cells, twins: tw, cornerShare: tw ? corner / tw : null, medianNear: near.length ? near[Math.floor(near.length / 2)] : null });
  }
  return rows;
}
module.exports = { smooth, study };
if (require.main === module) {
  const n = Number(process.argv[2]) || 8, c = Number(process.argv[3]) || 300;
  console.log(`${n}x${n}, ${c} pictures per q`);
  for (const s of study(n, c)) console.log(`q=${s.q.toFixed(2)} runs/row ${s.runsPerRow.toFixed(2)}  blind ${(100 * s.blind).toFixed(0)}%  unique ${(100 * s.unique).toFixed(0)}%  blind&unique ${(100 * s.blindUnique).toFixed(1)}%  twins ${s.twins}, corner-swap share ${s.cornerShare === null ? '-' : (100 * s.cornerShare).toFixed(0) + '%'}, median nearest twin ${s.medianNear}`);
}
