#!/usr/bin/env node
'use strict';
// agent-5-even.js (thread blind-unique, agent-5): the twin side of team even's blind pictures. Samples
// n x n pictures made only of blind lines (a line is blind when it has a block and its longest block is
// no longer than its slack), rows drawn uniformly from blind rows, pictures with a non-blind column
// rejected; then for the ambiguous ones, the nearest twin and whether it is a 4-square corner swap.
//   node threads/blind-unique/agent-5-even.js
const S = require('../../puzzles/measurements/solver.js');
const { twinShape } = require('./agent-5-twins.js');
const blindLine = (line) => { const c = S.lineClue(line); if (!c.length) return false; const slack = line.length - c.reduce((a, b) => a + b, 0) - (c.length - 1); return Math.max(...c) <= slack; };
function blindRows(n) { const out = []; for (let m = 0; m < 1 << n; m++) { const l = Array.from({ length: n }, (_, i) => (m >> i) & 1); if (blindLine(l)) out.push(l); } return out; }
function sample(n, want, r) {
  const rows = blindRows(n), out = [];
  let tries = 0;
  while (out.length < want && tries < 5e6) {
    tries++;
    const g = Array.from({ length: n }, () => rows[Math.floor(r() * rows.length)]);
    let ok = true; for (let x = 0; x < n && ok; x++) ok = blindLine(g.map((row) => row[x]));
    if (ok) out.push(g.map((row) => row.slice()));
  }
  return out;
}
const r = S.rng(55);
for (const n of [4, 5, 6, 7]) {
  const pics = sample(n, 400, r);
  let uniq = 0, tw = 0, corner = 0; const near = []; let unk = 0;
  for (const g of pics) { const t = twinShape(g); if (t.status === 'unknown') { unk++; continue; } if (t.status === 'unique') uniq++; else { tw++; if (t.corner) corner++; near.push(t.near); } }
  near.sort((a, b) => a - b);
  console.log(`${n}x${n} blind pictures: ${pics.length} sampled, unique ${(100 * uniq / (pics.length - unk)).toFixed(1)}%, twins ${tw}: corner-swap share ${(100 * corner / tw).toFixed(0)}%, median nearest twin ${near[near.length >> 1]}, distances 4/6/8+: ${near.filter((d) => d === 4).length}/${near.filter((d) => d === 6).length}/${near.filter((d) => d >= 8).length}`);
}
