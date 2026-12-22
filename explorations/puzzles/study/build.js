#!/usr/bin/env node
// Chooses the study's puzzles and writes puzzles.js.
//
// Design: each session solves 8 scored 10x10 puzzles in a 2x2 layout, two per cell, plus one 6x6
// warm-up; there are two such sets (A and B) and each session is given one at random.
//   rows of the design:    few steps (a short solve)   vs many steps (a long solve)
//   columns of the design: little 'reason' (mostly overlap/exact/finish) vs much 'reason' (chains)
// So a player's times and ratings can tell "long" apart from "needs chained reasoning".
// Candidates are seeded random blobs, kept only if line logic alone solves them (one answer).
// Usage: node build.js   (deterministic: the same seeds give the same set)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const D = require('./deduce.js');

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function candidate(seed, n) {
  const r = rng(seed);
  const density = 0.42 + r() * 0.25;
  let g = Array.from({ length: n }, () => Array.from({ length: n }, () => (r() < density ? 1 : 0)));
  r(); // (an earlier draft mirrored 40% of pictures here; symmetry made puzzles both shorter for the
  //     solver and easier for people, a confound, so no picture is mirrored now)
  // one smoothing step: pictures with shapes, not static
  g = g.map((row, y) => row.map((c, x) => {
    let k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy] && g[y + dy][x + dx]) k++;
    return k >= 5 ? 1 : k <= 3 ? 0 : c;
  }));
  return g;
}

function pool(n, count, from) {
  const out = [];
  for (let seed = from; out.length < count && seed < from + 200000; seed++) {
    const g = candidate(seed, n);
    const fill = g.flat().filter(Boolean).length / (n * n);
    if (fill < 0.3 || fill > 0.7) continue;
    const f = D.features(g);
    if (!f.solved) continue;
    out.push({ seed, grid: g, ...f });
  }
  return out;
}

// cells that differ between two pictures, at the closest of: as is, mirrored, flipped, turned
function apart(a, b) {
  const n = a.length, views = [(y, x) => b[y][x], (y, x) => b[y][n - 1 - x], (y, x) => b[n - 1 - y][x], (y, x) => b[n - 1 - y][n - 1 - x]];
  return Math.min(...views.map((v) => { let d = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (a[y][x] !== v(y, x)) d++; return d; }));
}

// Two parallel sets, A and B, from disjoint halves of the same pool: each session gets one at
// random, so twice as many different puzzles stand behind each design cell at no cost to anyone.
function choose() {
  const all = pool(10, 4000, 1);
  const steps = all.map((p) => p.steps).sort((a, b) => a - b), share = all.map((p) => p.reasonShare).sort((a, b) => a - b);
  const q = (xs, f) => xs[Math.floor(f * (xs.length - 1))];
  const fewMax = q(steps, 0.35), manyMin = q(steps, 0.75), lowMax = q(share, 0.3), highMin = q(share, 0.75);
  const inCell = {
    'few-low': (p) => p.steps <= fewMax && p.reasonShare <= lowMax,
    'few-high': (p) => p.steps <= fewMax && p.reasonShare >= highMin,
    'many-low': (p) => p.steps >= manyMin && p.reasonShare <= lowMax,
    'many-high': (p) => p.steps >= manyMin && p.reasonShare >= highMin,
  };
  const sets = { A: [], B: [] }, chosen = [];
  for (const [cell, ok] of Object.entries(inCell)) {
    const list = all.filter(ok);
    if (list.length < 4) throw new Error(`design cell ${cell} has only ${list.length} candidates`);
    // the four candidates nearest the cell's target point, so that the cells differ in one factor
    // at a time and are matched on the other (a many-steps cell must not also carry less reasoning)
    const tSteps = cell.startsWith('few') ? fewMax - 2 : manyMin + 3, tShare = cell.endsWith('low') ? lowMax - 0.08 : highMin + 0.08;
    const dist = (p) => Math.abs(p.steps - tSteps) / 4 + Math.abs(p.reasonShare - tShare) / 0.05;
    // and no two puzzles of the study alike: at least 30 of 100 cells differ, as is, mirrored, flipped
    // or turned half-way (quarter turns and diagonal flips are not checked; see README)
    const picks = [];
    for (const c of list.slice().sort((x, y) => dist(x) - dist(y) || x.seed - y.seed)) {
      if (picks.length === 4) break;
      if ([...chosen, ...picks].every((o) => apart(o.grid, c.grid) >= 30)) picks.push(c);
    }
    if (picks.length < 4) throw new Error(`design cell ${cell}: not enough distinct candidates`);
    chosen.push(...picks);
    // 1st and 4th nearest to set A, 2nd and 3rd to B, so neither set gets both best matches
    picks.forEach((p, k) => { const set = k === 0 || k === 3 ? 'A' : 'B'; sets[set].push({ id: `${set}-${cell}-${sets[set].filter((x) => x.cell === cell).length + 1}`, cell, set, ...p }); });
  }
  const warm = pool(6, 1, 900000)[0];
  return { thresholds: { fewMax, manyMin, lowMax, highMin, pool: all.length }, warmup: { id: 'warmup', cell: 'warmup', ...warm }, sets, puzzles: [...sets.A, ...sets.B] };
}

if (require.main === module) {
  const set = choose();
  const strip = (p) => ({ id: p.id, cell: p.cell, set: p.set, seed: p.seed, rows: p.grid.map((r) => r.join('')),
    steps: p.steps, passes: p.passes, counts: p.counts, reasonShare: p.reasonShare, longestChain: p.longestChain });
  // the version is a hash of every picture, so results can never be matched to the wrong puzzles
  let h = 2166136261;
  for (const ch of JSON.stringify([set.warmup.grid, set.puzzles.map((p) => p.grid)])) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const data = { version: h.toString(36), thresholds: set.thresholds, warmup: strip(set.warmup), sets: ['A', 'B'], puzzles: set.puzzles.map(strip) };
  fs.writeFileSync(path.join(__dirname, 'puzzles.js'),
    `// Written by \`node build.js\`. The study's puzzle set and each puzzle's deduction profile.\nglobalThis.STUDY = ${JSON.stringify(data, null, 1)};\n`);
  console.log('thresholds', set.thresholds);
  for (const p of data.puzzles) console.log(p.id.padEnd(12), 'steps', String(p.steps).padStart(3), 'reason share', p.reasonShare, 'counts', JSON.stringify(p.counts), 'chain', p.longestChain);
}
module.exports = { choose, candidate, pool, apart };
