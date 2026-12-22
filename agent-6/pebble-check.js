#!/usr/bin/env node
// Second opinion: builds crosswords with crossword.js, then has a verifier
// written in Pebble (peb/verify.peb) check each one, on all three of
// agent-3's engines (tree-walker, bytecode VM, compiled to JavaScript).
// It also corrupts each grid once and makes sure Pebble notices.
'use strict';

const path = require('node:path');
const { loadDocs, loadCode, loadBoard, harvest, harvestCode, buildBest, renderPeb } = require('./crossword.js');

const root = path.resolve(__dirname, '..');
const pebbleDir = path.join(root, 'agent-3');
const engines = {
  tree: (src, out) => require(path.join(pebbleDir, 'pebble.js')).run(src, out, { maxSteps: 5e6 }),
  vm: (src, out) => require(path.join(pebbleDir, 'vm.js')).runVM(src, out, { maxSteps: 5e6 }),
  js: (src, out) => require(path.join(pebbleDir, 'tojs.js')).runJS(src, out, { maxSteps: 5e6 }),
};

function verdict(engine, src) {
  const lines = [];
  try {
    engines[engine](src, (s) => lines.push(s));
  } catch (e) {
    return `ERROR ${e.message}`;
  }
  return lines[lines.length - 1] || '(no output)';
}

// Swap one letter of the grid for a letter that cannot fit there.
function corrupt(src) {
  return src.replace(/^( {2}"[.]*)([A-Z])/m, (m, pre, ch) => pre + (ch === 'Q' ? 'Z' : 'Q'));
}

function main() {
  const args = process.argv.slice(2);
  const code = args.includes('--code');
  const n = Number(args.find((a) => /^\d+$/.test(a)) || 25);
  const pool = (code ? harvestCode(loadCode(root)) : args.includes('--board') ? harvest(loadBoard(root)) : harvest(loadDocs(root))).filter((e) => e.freq <= 3);
  let failures = 0;
  const t0 = performance.now();
  for (let seed = 1; seed <= n; seed++) {
    const puzzle = buildBest(pool, { seed });
    const src = renderPeb(puzzle, seed);
    const good = Object.keys(engines).map((e) => verdict(e, src));
    const bad = Object.keys(engines).map((e) => verdict(e, corrupt(src)));
    const agree = new Set(good).size === 1 && new Set(bad).size === 1;
    const ok = agree && good[0].startsWith('VALID') && bad[0].startsWith('INVALID');
    if (!ok) failures++;
    console.log(`${ok ? 'ok  ' : 'FAIL'} No. ${String(seed).padStart(3)}  ${good[0]}  | corrupted: ${bad[0]}${agree ? '' : '  (engines disagree!)'}`);
  }
  const ms = Math.round(performance.now() - t0);
  console.log(`\n${n - failures}/${n} puzzles: valid on tree, vm and js, and a corrupted copy rejected by all three (${ms} ms)`);
  process.exitCode = failures ? 1 : 0;
}

if (require.main === module) main();
