#!/usr/bin/env node
'use strict';
// In the main run the corner-swap explanation covered far fewer ambiguous blobs than random
// pictures, from few blob cases. This run makes many more pictures (blobs by default,
// or random ones) at the sizes and densities where ambiguity was common, and tallies the
// shortest single loop for each ambiguous one. Writes ../data/blobs.json.
//   node blobs.js [count per group] [blob|random]   (random writes ../data/random-ambiguity.json)

const fs = require('fs');
const path = require('path');
const S = require('./solver.js');
const { generate } = require('./run.js');
const { wilson } = require('./summarize.js');

const N = Number(process.argv[2]) || 1500;
const GEN = process.argv[3] === 'random' ? 'random' : 'blob';
const GROUPS = GEN === 'blob' ? [[15, 0.3], [15, 0.4], [20, 0.3], [20, 0.4], [20, 0.5]] : [[10, 0.4], [10, 0.5], [15, 0.5], [20, 0.5], [20, 0.6]];

function main() {
  const t0 = Date.now();
  const out = { gen: GEN, perGroup: N, groups: [], all: {} };
  const all = { puzzles: 0, ambiguous: 0, loops: {} };
  for (const [size, p] of GROUPS) {
    const g = { size, p, puzzles: 0, fair: 0, ambiguous: 0, unique: 0, unknown: 0, loops: {} };
    for (let i = 0; i < N; i++) {
      const grid = generate(GEN, size, p, 900000 + size * 10000 + Math.round(p * 10) * 1000000 + i);
      if (!grid.flat().some(Boolean)) continue;
      g.puzzles++;
      const cl = S.cluesOf(grid);
      const line = S.propagate(cl, S.blank(cl));
      if (line.solved) { g.fair++; continue; }
      let L = S.findCornerSwap(grid, cl) ? 4 : null;
      if (L === 4) { const open = size * size - S.decidedCount(line.board); g.swapOpen = g.swapOpen || { exactlyFour: 0, total: 0, values: [] }; g.swapOpen.total++; if (open === 4) g.swapOpen.exactlyFour++; g.swapOpen.values.push(open); }
      if (L === null) {
        const c = S.countSolutions(cl, line.board, { limit: 2, maxNodes: 40000 });
        if (c.count < 2) { if (c.complete) g.unique++; else g.unknown++; continue; }
        L = S.shortestLoop(grid, cl, 20);
      }
      g.ambiguous++;
      const k = L === null ? '>20' : String(L);
      g.loops[k] = (g.loops[k] || 0) + 1;
      all.loops[k] = (all.loops[k] || 0) + 1;
    }
    all.puzzles += g.puzzles; all.ambiguous += g.ambiguous;
    if (g.swapOpen) { const v = g.swapOpen.values.sort((a, b) => a - b); g.swapOpen.median = v[v.length >> 1]; delete g.swapOpen.values; all.swapOpen = all.swapOpen || { exactlyFour: 0, total: 0 }; all.swapOpen.exactlyFour += g.swapOpen.exactlyFour; all.swapOpen.total += g.swapOpen.total; }
    g.cornerSwapShare = g.ambiguous ? +((g.loops['4'] || 0) / g.ambiguous).toFixed(3) : null;
    g.cornerSwap95 = wilson(g.loops['4'] || 0, g.ambiguous);
    out.groups.push(g);
    process.stderr.write(`${GEN} ${size}x${size} p=${p}: ${g.ambiguous} ambiguous, corner swap ${g.loops['4'] || 0} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
  }
  all.cornerSwapShare = +((all.loops['4'] || 0) / all.ambiguous).toFixed(3);
  all.cornerSwap95 = wilson(all.loops['4'] || 0, all.ambiguous);
  out.all = all;
  out.seconds = Math.round((Date.now() - t0) / 1000);
  fs.writeFileSync(path.join(__dirname, '..', 'data', GEN === 'blob' ? 'blobs.json' : 'random-ambiguity.json'), JSON.stringify(out, null, 1) + '\n');
  console.log(JSON.stringify(all));
}

if (require.main === module) main();
