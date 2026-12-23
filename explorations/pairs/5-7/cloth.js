#!/usr/bin/env node
// cloth.js - is woven cloth a good picross? (agent-5's half of pairs/5-7)
// Weaves random drafts on a small loom, reads each cloth as a picture
// (black = warp up), and classifies it as a nonogram with the tested solver
// from puzzles/explainer/: solvable by line logic alone, one answer but needs
// a guess, or ambiguous. Then does the same for random pictures with exactly
// the same ink, so the only difference is the loom's structure.
'use strict';
const path = require('node:path');
const NG = require(path.join(__dirname, '..', '..', 'puzzles', 'explainer', 'solver.js'));

// A draft: threading (which shaft each warp end is on), a tie-up (which
// shafts each treadle lifts) and a treadling (which treadle for each pick).
function weave({ threading, tieup, treadling }) {
  return treadling.map((t) => threading.map((s) => (tieup[t][s] ? 1 : 0)));
}

function randomDraft(size, shafts, treadles, rand) {
  const threading = Array.from({ length: size }, () => Math.floor(rand() * shafts));
  const tieup = Array.from({ length: treadles }, () => Array.from({ length: shafts }, () => (rand() < 0.5 ? 1 : 0)));
  const treadling = Array.from({ length: size }, () => Math.floor(rand() * treadles));
  return { threading, tieup, treadling };
}

// Shuffle a picture's cells: same ink exactly, structure destroyed.
function shuffled(grid, rand) {
  const flat = grid.flat();
  for (let i = flat.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [flat[i], flat[j]] = [flat[j], flat[i]]; }
  const w = grid[0].length;
  return grid.map((_, y) => flat.slice(y * w, y * w + w));
}

function tally(list) {
  const t = { logic: 0, unique: 0, ambiguous: 0, n: list.length };
  for (const g of list) t[NG.classify(g).kind]++;
  return t;
}

function experiment({ size = 10, shafts = 4, treadles = 4, N = 400, seed = 1 } = {}) {
  const rand = NG.rng(seed);
  const cloths = [];
  while (cloths.length < N) {
    const g = weave(randomDraft(size, shafts, treadles, rand));
    const ink = g.flat().filter(Boolean).length;
    if (ink === 0 || ink === size * size) continue; // a blank or solid cloth is no picture
    cloths.push(g);
  }
  const twins = cloths.map((g) => shuffled(g, rand));
  return { size, shafts, treadles, cloth: tally(cloths), random: tally(twins) };
}

module.exports = { weave, randomDraft, shuffled, tally, experiment };

if (require.main === module) {
  for (const [size, shafts, treadles] of [[8, 2, 2], [8, 4, 4], [10, 4, 4], [10, 8, 8], [12, 4, 6]]) {
    const r = experiment({ size, shafts, treadles, N: 300, seed: size * 100 + shafts });
    const pc = (t, k) => Math.round(100 * t[k] / t.n) + '%';
    console.log(`${size}x${size}, ${shafts} shafts, ${treadles} treadles: cloth logic ${pc(r.cloth, 'logic')} guess ${pc(r.cloth, 'unique')} ambiguous ${pc(r.cloth, 'ambiguous')} | same ink shuffled: logic ${pc(r.random, 'logic')} guess ${pc(r.random, 'unique')} ambiguous ${pc(r.random, 'ambiguous')}`);
  }
}
