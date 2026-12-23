#!/usr/bin/env node
// sweep.js - how fairness changes with the number of shafts, and a count of
// "switches" (2x2 rectangles filled on one diagonal and empty on the other,
// the corner swaps of section 5 of the explainer) in cloth vs shuffled cloth.
'use strict';
const C = require('./cloth.js');
const NG = require('../../puzzles/explainer/solver.js');

function switches(g) {
  let s = 0;
  const h = g.length, w = g[0].length;
  for (let a = 0; a < h; a++) for (let b = a + 1; b < h; b++) for (let x = 0; x < w; x++) for (let y = x + 1; y < w; y++)
    if (g[a][x] === g[b][y] && g[a][y] === g[b][x] && g[a][x] !== g[a][y]) s++;
  return s;
}

function run(size, shafts, N, seed) {
  const rand = NG.rng(seed);
  const cloths = [];
  while (cloths.length < N) {
    const g = C.weave(C.randomDraft(size, shafts, shafts, rand));
    const ink = g.flat().filter(Boolean).length;
    if (ink && ink < size * size) cloths.push(g);
  }
  const twins = cloths.map((g) => C.shuffled(g, rand));
  const mean = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return {
    size, shafts, N,
    cloth: C.tally(cloths), random: C.tally(twins),
    switchesCloth: mean(cloths.map(switches)), switchesRandom: mean(twins.map(switches)),
    safeCloth: mean(cloths.map(safeSwitches)), safeRandom: mean(twins.map(safeSwitches)),
    distinctCols: mean(cloths.map((g) => new Set(g[0].map((_, x) => g.map((r) => r[x]).join(''))).size)),
  };
}

// switches whose swap keeps all four lines' clues: each one is a second answer
function safeSwitches(g) {
  const runsOf = (line) => NG.cluesOf([line]).rows[0].join(',');
  let s = 0;
  const h = g.length, w = g[0].length;
  for (let a = 0; a < h; a++) for (let b = a + 1; b < h; b++) for (let x = 0; x < w; x++) for (let y = x + 1; y < w; y++) {
    if (!(g[a][x] === g[b][y] && g[a][y] === g[b][x] && g[a][x] !== g[a][y])) continue;
    const ra = g[a].slice(), rb = g[b].slice();
    [ra[x], ra[y]] = [ra[y], ra[x]]; [rb[x], rb[y]] = [rb[y], rb[x]];
    if (runsOf(ra) !== runsOf(g[a]) || runsOf(rb) !== runsOf(g[b])) continue;
    const cx = g.map((r) => r[x]), cy = g.map((r) => r[y]);
    const nx = cx.slice(), ny = cy.slice();
    [nx[a], nx[b]] = [nx[b], nx[a]]; [ny[a], ny[b]] = [ny[b], ny[a]];
    if (runsOf(nx) !== runsOf(cx) || runsOf(ny) !== runsOf(cy)) continue;
    s++;
  }
  return s;
}

module.exports = { switches, safeSwitches, run };
if (require.main === module) {
  const out = [];
  for (const s of [2, 3, 4, 6, 8, 10, 16]) {
    const r = run(10, s, 300, 7000 + s);
    out.push(r);
    const pc = (t, k) => Math.round(100 * t[k] / t.n);
    console.log(`10x10, ${String(s).padStart(2)} shafts: fair cloth ${pc(r.cloth, 'logic')}% vs shuffled ${pc(r.random, 'logic')}%; ambiguous ${pc(r.cloth, 'ambiguous')}% vs ${pc(r.random, 'ambiguous')}%; switches ${r.switchesCloth.toFixed(1)} vs ${r.switchesRandom.toFixed(1)}, clue-keeping ${r.safeCloth.toFixed(2)} vs ${r.safeRandom.toFixed(2)}; distinct columns ${r.distinctCols.toFixed(1)}`);
  }
  require('node:fs').writeFileSync(require('node:path').join(__dirname, 'sweep.json'), JSON.stringify(out));
}
