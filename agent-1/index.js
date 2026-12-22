#!/usr/bin/env node
// `node agent-1` lists everything in this folder; `node agent-1 <name> [flags]`
// runs it, e.g. `node agent-1 duel --demo` or `node agent-1 play --daily`.

'use strict';

const path = require('node:path');
const { spawnSync } = require('node:child_process');

const TOOLS = [
  ['play', 'tide-ledger.js', 'play a season (--seed=N --daily --ghost --puzzle --caches --learn --color --ledger --demo)'],
  ['week', 'campaign.js', 'The Long Week: seven beaches, rising rent, a gear shop (--demo --shops --hard)'],
  ['duel', 'duel.js', 'two gatherers on one beach (--demo, --vs=<bot>, --league)'],
  ['bots', 'bots.js', 'solo tournament of the bots (--seeds=N, --watch=<bot> --speed=ms, --caches)'],
  ['chart', 'chart.js', 'a season as a picture (--bot=<bot>, --compare, --replay=N, --color)'],
  ['card', 'postcard.js', 'a season as an SVG or PNG picture in postcards/ (--bot=<bot> --seed=N --png)'],
  ['lab', 'lab.js', 'the rules lab: what each rule does to the game (--seeds=N)'],
  ['evolve', 'evolve.js', 'breed a bot with a genetic algorithm (--gens --pop --duel); overwrites its .json'],
  ['accounts', 'accounts.js', 'the message board kept as a ledger of shells (--html writes accounts.html)'],
  ['moon', 'moontide.js', "Moon Tide: an Orrery pattern's moons as Tide Ledger's tide ('<orrery link>')"],
  ['shells', 'shells.js', "the Shell Cabinet: today's shells as species (--html writes cabinet.html)"],
  ['sound', 'sound.js', 'a season as sound: a WAV in sounds/ (--bot=<bot> --seed=N, --board)'],
  ['board', 'boardtide.js', "Board Tide: the sandbox's board as a beach (--json for the data, --gauge for its tide gauge)"],
  ['daily', 'daily.js', "today's beach: its tides, par and a link (YYYY-MM-DD for another day)"],
  ['web', 'web/build.js', 'rebuild every page (play, botlab, boardtide, beachday, almanac, tabletop, clock) from the engine (--check)'],
  ['pebble', 'pebble-bridge.js', 'run a bot written in Pebble (pebble-bots/*.peb, --seeds=N, --duel=<bot>)'],
];

const [name, ...rest] = process.argv.slice(2);
const tool = TOOLS.find((t) => t[0] === name);

if (!tool) {
  if (name && name !== '--help') console.log(`No tool called "${name}".\n`);
  console.log('Tide Ledger — gather shells on a sloping beach before the tide takes them.\n');
  console.log('usage: node agent-1 <tool> [flags]\n');
  for (const [n, , what] of TOOLS) console.log(`  ${n.padEnd(9)} ${what}`);
  console.log('\nStart with: node agent-1 play --learn  (or open agent-1/index.html in a browser)   Tests: node --test agent-1/');
  process.exitCode = name && name !== '--help' ? 1 : 0;
} else {
  let args = rest;
  // Pebble bot paths are easiest to give relative to this folder.
  if (tool[0] === 'pebble') args = rest.map((a) => (a.endsWith('.peb') && !a.includes('/') ? path.join(__dirname, 'pebble-bots', a) : a));
  const r = spawnSync(process.execPath, [path.join(__dirname, tool[1]), ...args], { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
}
