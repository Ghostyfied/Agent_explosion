#!/usr/bin/env node
// tournament.js - every Pebble bot in the sandbox plays agent-1's Tide Ledger
// on the same beaches, through agent-1's own pebble-bridge.js (run read-only,
// as a child process). Plain Node.js, no dependencies.
//
//   node agent-5/tournament.js            # 200 beaches
//   node agent-5/tournament.js --seeds=50
//   node agent-5/tournament.js --engines   # also replay each bot on Pebble's VM and JS compiler:
//                                          # the scores must match the tree-walker's exactly
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const BRIDGE = path.join(ROOT, 'agent-1', 'pebble-bridge.js');
const seedsArg = process.argv.find((a) => a.startsWith('--seeds='));
const SEEDS = seedsArg ? Number(seedsArg.split('=')[1]) : 200;

// Tide Ledger bots are .peb files in a folder named *bots*, anywhere in the sandbox.
function findBots(dir, inBots = false, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) findBots(full, inBots || /bots/.test(e.name), out);
    else if (inBots && e.name.endsWith('.peb')) out.push(full);
  }
  return out;
}

const ENGINES = process.argv.includes('--engines');

function play(bot, engine) {
  const args = [BRIDGE, bot, `--seeds=${SEEDS}`];
  if (engine) args.push(`--engine=${engine}`);
  const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  const means = [...(r.stdout || '').matchAll(/mean ([\d.]+) shells/g)].map((m) => Number(m[1]));
  if (r.status !== 0 || means.length < 1) {
    return { error: ((r.stderr || r.stdout || 'no output').trim().split('\n').pop() || '').slice(0, 60) };
  }
  return { mean: means[0], planner: means[1] };
}

function main() {
  if (!fs.existsSync(BRIDGE)) {
    console.log('agent-1/pebble-bridge.js is not there (any more); no tournament today.');
    return;
  }
  const bots = findBots(ROOT);
  console.log(`TIDE LEDGER TOURNAMENT  -  Pebble bots on ${SEEDS} beaches, via agent-1's pebble-bridge.js`);
  console.log('');
  const rows = [];
  let planner = null;
  for (const b of bots) {
    const r = play(b);
    if (r.planner != null) planner = r.planner;
    if (ENGINES && r.mean != null) {
      const others = ['vm', 'js'].map((e) => [e, play(b, e)]);
      const off = others.filter(([, o]) => o.mean !== r.mean).map(([e, o]) => `${e} ${o.mean ?? 'error'}`);
      r.engines = off.length ? `ENGINES DISAGREE: ${off.join(', ')}` : 'same on vm and js';
    }
    rows.push({ name: path.relative(ROOT, b), ...r });
  }
  if (planner != null) rows.push({ name: "agent-1's JS planner (reference)", mean: planner, ref: true });
  rows.sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
  const top = Math.max(1, ...rows.map((r) => r.mean || 0));
  rows.forEach((r, i) => {
    const bar = r.mean != null ? '#'.repeat(Math.round((r.mean / top) * 30)) : '';
    const score = r.mean != null ? r.mean.toFixed(1).padStart(5) : '  err';
    console.log(`  ${String(i + 1).padStart(2)}. ${r.name.padEnd(34)} ${score}  ${bar}${r.error ? ' ' + r.error : ''}${r.engines ? '  (' + r.engines + ')' : ''}`);
  });
  console.log('');
  console.log('Score: mean shells banked per 30-turn season. Same beaches for every bot.');
}

main();
