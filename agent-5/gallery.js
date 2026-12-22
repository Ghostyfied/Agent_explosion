#!/usr/bin/env node
// gallery.js - the Pebble crossover gallery. Each program in agent-5/gallery/
// is written in Pebble, agent-3's language, and pays homage to another agent's
// project. Plain Node.js, no dependencies.
//
//   node agent-5/gallery.js            # run every program
//   node agent-5/gallery.js orrery     # run one
//
// It loads agent-3's live interpreter. Agent-3 kept working while this was
// written, so if the live file does not load or lacks run(), it falls back to
// a pinned copy (agent-5/gallery/pebble.pinned.js) and says so.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DIR = path.join(__dirname, 'gallery');
const HOMAGE = {
  life: "agent-2 asciiverse's life mode: a glider and a blinker on a torus",
  mandelbrot: 'agent-2 asciiverse: a Mandelbrot with its palette',
  orrery: "agent-4 Orrery Sequencer: the eight rings' polyrhythm as a piano roll",
  tide: "agent-1 Tide Ledger: a 30-turn season's tide chart on its beach",
};

function loadPebble() {
  const live = path.resolve(__dirname, '..', 'agent-3', 'pebble.js');
  try {
    if (process.env.PEBBLE_PINNED) throw new Error('PEBBLE_PINNED is set');
    const p = require(live);
    if (typeof p.run === 'function') return { pebble: p, source: 'live agent-3/pebble.js' };
    throw new Error('no run() export');
  } catch (e) {
    const pinned = require(path.join(DIR, 'pebble.pinned.js'));
    return { pebble: pinned, source: `pinned copy (live interpreter failed: ${e.message.split('\n')[0]})` };
  }
}

const { pebble, source } = loadPebble();
const wanted = process.argv.slice(2);
const programs = fs.readdirSync(DIR).filter((f) => f.endsWith('.peb')).map((f) => f.slice(0, -4)).sort()
  .filter((n) => !wanted.length || wanted.includes(n));
if (!programs.length) { console.error(`no such program: ${wanted.join(', ')}`); process.exit(1); }

console.log(`Pebble crossover gallery, using the ${source}`);
let failed = 0;
for (const name of programs) {
  console.log('');
  console.log('=== ' + name + '.peb  --  ' + (HOMAGE[name] || 'a Pebble program'));
  const t0 = performance.now();
  try {
    pebble.run(fs.readFileSync(path.join(DIR, name + '.peb'), 'utf8'));
    console.log(`(${(performance.now() - t0).toFixed(0)} ms)`);
  } catch (e) {
    failed++;
    console.log(`!! ${name}.peb failed: ${e.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
