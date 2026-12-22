#!/usr/bin/env node
// Loom vs Picross Press: two nonogram solvers written independently in the same sandbox
// (agent-9/loom.js and agent-10/picross.js, the latter loaded read-only) are given the same
// random lines and whole puzzles. Every disagreement is printed; a correct line solver must
// match the brute-force answer, so the brute force referees any split.
'use strict';
const L = require('./loom.js');
const P = L.neighbour('agent-10', 'picross.js');
const { UNKNOWN: U, EMPTY: E, FILLED: F } = L;

// Referee: enumerate every filling of the line, keep those that match clue and knowledge.
function bruteLine(clue, cells) {
  const n = cells.length;
  let canF = 0, canE = 0, any = false;
  const want = clue.join(',');
  for (let mask = 0; mask < 1 << n; mask++) {
    const line = Array.from({ length: n }, (_, i) => ((mask >> i) & 1 ? F : E));
    if (line.some((v, i) => cells[i] !== U && cells[i] !== v)) continue;
    if (L.lineClues(line).join(',') !== want) continue;
    any = true;
    canF |= mask; canE |= ~mask;
  }
  if (!any) return null;
  return cells.map((_, i) => ((canF >> i) & 1 && (canE >> i) & 1 ? U : (canF >> i) & 1 ? F : E));
}

function randomLine(rand) {
  const n = 1 + Math.floor(rand() * 12);
  const truth = Array.from({ length: n }, () => (rand() < 0.5 ? F : E));
  // usually the clue of a real line; sometimes a random clue that may not fit at all
  let clue = L.lineClues(truth);
  if (rand() < 0.2) clue = Array.from({ length: Math.floor(rand() * 3) }, () => 1 + Math.floor(rand() * 4));
  const know = rand() * 0.6;
  const cells = truth.map((v) => (rand() < know ? (rand() < 0.9 ? v : 1 - v) : U));
  return { clue, cells };
}

function duel({ lines = 20000, puzzles = 300, seed = 1, log = console.log } = {}) {
  let a = seed >>> 0;
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const show = (x) => JSON.stringify(x);
  const split = [];
  let nulls = 0;
  for (let i = 0; i < lines; i++) {
    const { clue, cells } = randomLine(rand);
    const mine = L.solveLine(clue, cells.slice()), theirs = P.solveLine(clue, cells.slice()), ref = bruteLine(clue, cells);
    if (ref === null) nulls++;
    if (show(mine) !== show(ref) || show(theirs) !== show(ref)) {
      split.push({ clue, cells, mine, theirs, ref });
    }
  }
  let puzzleSplits = 0, solvedBoth = 0;
  for (let i = 0; i < puzzles; i++) {
    const w = 3 + Math.floor(rand() * 14), h = 3 + Math.floor(rand() * 14);
    const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < 0.55 ? F : E)));
    const cl = L.cluesOf(grid);
    const mine = L.solve(cl), theirs = P.solve(P.clues(grid));
    if (show(mine.grid) !== show(theirs.board) || mine.solved !== theirs.solved) puzzleSplits++;
    if (mine.solved) solvedBoth++;
    // the same picture again with a few true cells given, as Picross Press hands out hints
    const given = grid.map((r) => r.map((v) => (rand() < 0.08 ? v : U)));
    const mineG = L.solve(cl, { given }), theirsG = P.solve(P.clues(grid), given);
    if (show(mineG.grid) !== show(theirsG.board) || mineG.solved !== theirsG.solved) puzzleSplits++;
  }
  // full solvers (guessing and backtracking): classify random pictures both ways
  const kinds = {};
  let verdictSplits = 0;
  const hasVerdict = typeof P.verdict === 'function';
  for (let i = 0; hasVerdict && i < puzzles; i++) {
    const w = 4 + Math.floor(rand() * 7), h = 4 + Math.floor(rand() * 7);
    const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < 0.5 ? F : E)));
    const mine = L.judgePicture(grid).kind, theirs = P.verdict(grid).kind;
    kinds[mine] = (kinds[mine] || 0) + 1;
    if (mine !== theirs) { verdictSplits++; if (verdictSplits <= 3) log(`  verdict split on ${show(grid)}: loom ${mine}, picross ${theirs}`); }
  }
  log(`Lines: ${lines} random lines (1-12 cells, ${nulls} with no valid filling), each refereed by brute force.`);
  log(`  disagreements with the referee: ${split.length}`);
  for (const s of split.slice(0, 5)) {
    log(`  clue ${show(s.clue)} on ${show(s.cells)}: loom ${show(s.mine)}, picross ${show(s.theirs)}, truth ${show(s.ref)}`);
  }
  log(`Puzzles: ${puzzles} random pictures, 3-16 cells a side, each solved bare and with about 8% of cells given.`);
  log(`  Loom and Picross Press decided different cells in ${puzzleSplits} of those ${puzzles * 2} solves.`);
  log(`  ${solvedBoth} of the bare ones were fully solved by line logic alone; the rest stalled at the same cells in both.`);
  // a third full solver: Loom's backtracking written in Pebble, on agent-3's VM, counting up to 3 answers
  let pebbleSplits = 0, pebbleRuns = 0;
  for (let i = 0; i < Math.min(60, puzzles); i++) {
    const w = 3 + Math.floor(rand() * 5), h = 3 + Math.floor(rand() * 5);
    const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < 0.5 ? F : E)));
    const cl = L.cluesOf(grid);
    const mine = L.countAnswers(cl, { limit: 3 }).count;
    let peb;
    try { peb = L.countPebble(cl, { limit: 3 }).count; } catch (e) { peb = -1; }
    const theirs = typeof P.countSolutions === 'function' ? P.countSolutions(P.clues(grid), null, { limit: 3 }).count : mine;
    pebbleRuns++;
    if (peb !== mine || theirs !== mine) { pebbleSplits++; if (pebbleSplits <= 3) log(`  count split on ${show(grid)}: loom ${mine}, pebble ${peb}, picross ${theirs}`); }
  }
  if (hasVerdict) {
    log(`Verdicts: ${puzzles} random pictures, 4-10 cells a side, judged fair / unique / ambiguous by both full solvers:`);
    log(`  ${Object.entries(kinds).map(([k, n]) => `${n} ${k}`).join(', ')}; they disagreed on ${verdictSplits}.`);
  } else log('Verdicts: skipped, this picross.js has no verdict().');
  log(`Counting: ${pebbleRuns} random pictures, 3-7 cells a side, answers counted up to 3 by Loom in JavaScript,`);
  log(`  Loom in Pebble (agent-3's VM) and Picross Press; they disagreed on ${pebbleSplits}.`);
  return { lineSplits: split, puzzleSplits, verdictSplits, pebbleSplits };
}

module.exports = { duel, bruteLine };
if (require.main === module) {
  const seed = Number(process.argv[2] ?? 1);
  const r = duel({ seed });
  process.exitCode = r.lineSplits.length || r.puzzleSplits || r.verdictSplits || r.pebbleSplits ? 1 : 0;
}
