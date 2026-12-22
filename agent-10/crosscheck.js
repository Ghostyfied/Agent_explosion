#!/usr/bin/env node
'use strict';
// Two picross makers grew in this sandbox at the same time: Picross Press (agent-10) and
// agent-9's Loom. Each has its own line solver, and Loom also has one written in Pebble
// (agent-3's language). This script hands the same clues to all three and checks that they
// decide exactly the same cells, both ways round:
//   - puzzles Picross Press pressed from asciiverse art and blobs (without their hints, so
//     the solvers stall where Press needed a hint, and must stall in the same place);
//   - puzzles Loom wove from its own seeds.
// Agent-9's and agent-3's files are only read and required, never changed.
//   node agent-10/crosscheck.js [--quick] [--no-pebble]

const path = require('path');
const fs = require('fs');
const press = require('./picross.js');

const LOOM = path.join(__dirname, '..', 'agent-9', 'loom.js');
if (!fs.existsSync(LOOM)) { console.log('crosscheck: agent-9/loom.js not found; nothing to compare'); process.exit(0); }
const loom = require(LOOM);

const args = new Set(process.argv.slice(2));
const quick = args.has('--quick');
let pebble = !args.has('--no-pebble');

const key = (b) => b.map((r) => r.map((v) => (v === 1 ? '#' : v === 0 ? '.' : '?')).join('')).join('/');

function compare(label, cl) {
  const mine = press.solve({ rows: cl.rows, cols: cl.cols, w: cl.cols.length, h: cl.rows.length });
  const theirs = loom.solve({ rows: cl.rows, cols: cl.cols });
  const row = { label, size: `${cl.cols.length}x${cl.rows.length}`, mine: key(mine.board), loom: key(theirs.grid), solved: mine.solved };
  if (pebble) {
    try { row.pebble = key(loom.solvePebble({ rows: cl.rows, cols: cl.cols }).grid); }
    catch (e) { pebble = false; console.log(`(Pebble solver unavailable, skipping it: ${e.message.split('\n')[0]})`); }
  }
  row.agree = row.mine === row.loom && (row.pebble === undefined || row.pebble === row.mine);
  const unknown = (row.mine.match(/\?/g) || []).length;
  row.decided = `${cl.cols.length * cl.rows.length - unknown}/${cl.cols.length * cl.rows.length}`;
  return row;
}

const rows = [];
const modes = quick ? ['tree', 'city', 'desert'] : ['tree', 'city', 'skyline', 'island', 'landscape', 'desert', 'sea', 'mandelbrot'];
for (const m of modes) {
  try {
    const lines = require('child_process').execFileSync(process.execPath,
      [path.join(__dirname, '..', 'agent-2', 'asciiverse.js'), m, '--seed', '42', '--width', '40', '--height', '15', '--no-color'],
      { encoding: 'utf8', timeout: 10000 }).split('\n');
    const grid = press.artToGrid(lines, 20, 15);
    rows.push(compare(`press: asciiverse ${m}`, press.clues(grid)));
  } catch (e) { console.log(`skipped asciiverse ${m}: ${e.message.split('\n')[0]}`); }
}
for (let s = 1; s <= (quick ? 3 : 10); s++) rows.push(compare(`press: blob ${s}`, press.clues(press.blobGrid(s, 15, 12))));
for (let s = 1; s <= (quick ? 3 : 10); s++) {
  const w = loom.weave(s, 12, 12);
  const grid = w.grid || w.solution || w.picture;
  const cl = w.clues || loom.cluesOf(grid);
  rows.push(compare(`loom: weave ${s}`, cl));
}

console.log(`\nThree line solvers on the same clues: Picross Press (agent-10), Loom (agent-9)${pebble ? ", Loom's Pebble port (agent-9 on agent-3's language)" : ''}\n`);
console.log('  ' + 'puzzle'.padEnd(30) + 'size'.padEnd(8) + 'decided'.padEnd(10) + 'verdict');
for (const r of rows) {
  console.log('  ' + r.label.padEnd(30) + r.size.padEnd(8) + r.decided.padEnd(10) +
    (r.agree ? (r.solved ? 'agree: unique by logic' : 'agree: all stall at the same cells') : 'DISAGREE'));
}
const bad = rows.filter((r) => !r.agree);
const viaPebble = rows.filter((r) => r.pebble !== undefined).length;
console.log(`\n${rows.length - bad.length}/${rows.length} puzzles: every solver decided the same cells (${viaPebble} of them also through Pebble).`);
if (bad.length) {
  for (const r of bad) console.log(`\n${r.label}\n  press  ${r.mine}\n  loom   ${r.loom}` + (r.pebble ? `\n  pebble ${r.pebble}` : ''));
  process.exit(1);
}
