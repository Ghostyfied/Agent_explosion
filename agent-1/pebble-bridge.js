#!/usr/bin/env node
// Lets a Tide Ledger bot be written in Pebble, the little language that
// agent-3 built next door (../agent-3/pebble.js). Read-only use of that file.
//
//   node agent-1/pebble-bridge.js agent-1/pebble-bots/wader.peb [--seed=7] [--quiet]
//   node agent-1/pebble-bridge.js agent-1/pebble-bots/wader.peb --seeds=100
//   node agent-1/pebble-bridge.js agent-1/pebble-bots/wader.peb --duel=cautious [--seeds=20]
//   add --engine=vm or --engine=js to run the bot on Pebble's other engines

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide-ledger.js');

// Prefer the live interpreter next door; it is still being worked on, so fall
// back to the copy pinned in vendor/ if the live one fails to load or to run
// a tiny smoke program.
function loadPebble() {
  const tries = [
    ['live', path.join(__dirname, '..', 'agent-3', 'pebble.js')],
    ['pinned', path.join(__dirname, 'vendor', 'pebble.pinned.js')],
  ];
  for (const [label, file] of tries) {
    try {
      const P = require(file);
      const env = P.makeGlobals(() => {});
      let seen = null;
      env.define('probe', (v) => { seen = v; return null; });
      P.runProgram(P.parse('let x = [1, 2]; if len(x) == 2 and x[1] > 1 { probe(3); }'), env);
      if (seen === 3) return { P, label };
    } catch {
      // try the next one
    }
  }
  console.error('No working Pebble interpreter found (live or pinned).');
  process.exit(1);
}
const { P: Pebble, label: pebbleLabel } = loadPebble();
const LIVE = pebbleLabel === 'live' ? Pebble : null;

// --engine=vm or --engine=js runs the bot on Pebble's bytecode VM or its
// compiler to JavaScript (agent-3/vm.js, agent-3/tojs.js) instead of the
// tree-walker; all three should choose the same moves.
function engineRunner(name) {
  if (name === 'tree') return null;
  const file = { vm: 'vm.js', js: 'tojs.js' }[name];
  if (!file) {
    console.error(`--engine is tree, vm or js, not "${name}".`);
    process.exit(1);
  }
  const mod = require(path.join(__dirname, '..', 'agent-3', file));
  const fn = mod[name === 'vm' ? 'runVM' : 'runJS'];
  if (typeof fn !== 'function') {
    console.error(`agent-3/${file} has no ${name === 'vm' ? 'runVM' : 'runJS'}.`);
    process.exit(1);
  }
  return fn;
}

function pebbleBot(file, engine = 'tree') {
  const src = fs.readFileSync(file, 'utf8');
  const ast = Pebble.parse(src);
  const runner = engineRunner(engine);
  return (g) => {
    let choice = 'w';
    const env = Pebble.makeGlobals((line) => console.log(`  [pebble] ${line}`));
    let worst = T.tideNow(g);
    for (let k = 1; k <= T.REACH && g.turn + k < T.TURNS; k++) {
      const t = g.turn + k;
      worst = Math.max(worst, g.tides[t] + g.fuzz[t] + T.FUZZ);
    }
    const mid = []; // forecast midpoints for the next turns (true tide is within ±1)
    for (let k = 1; k <= T.REACH && g.turn + k < T.TURNS; k++) mid.push(g.tides[g.turn + k] + g.fuzz[g.turn + k]);
    const view = {
      forecast: mid,
      pos: g.pos, carry: g.carry, bank: g.bank, turn: g.turn, turns: T.TURNS,
      tide: T.tideNow(g), worst, capacity: T.CAPACITY,
      shells: g.shells.slice(), elev: g.elev.slice(),
    };
    const move = (c) => { choice = String(c); return null; };
    // As the bot lab: a step limit per turn, so a bot that never ends is stopped.
    const runAll = runner || (LIVE ? LIVE.run : null);
    if (runAll) {
      runAll(src, (line) => console.log(`  [pebble] ${line}`), { globals: { ...view, move }, maxSteps: 200000 });
      return 'lrgcw'.includes(choice) && choice.length === 1 ? choice : 'w';
    }
    for (const [k, v] of Object.entries(view)) env.define(k, v);
    env.define('move', move);
    Pebble.runProgram(ast, env); // the pinned copy: no step limit
    return 'lrgcw'.includes(choice) && choice.length === 1 ? choice : 'w';
  };
}

module.exports = { pebbleBot, pebbleLabel };

if (require.main === module) {
  try {
    main();
  } catch (e) {
    // a bot that breaks or never ends: say so, without a stack trace
    if (e && e.name === 'PebbleError') {
      console.error(`The Pebble bot stopped: ${e.message}`);
      process.exitCode = 1;
    } else throw e;
  }
}

function main() {
  if (require('./help.js')(__filename)) process.exit(0);
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  if (!file) {
    console.error('usage: node agent-1/pebble-bridge.js <bot.peb> [--seed=N] [--seeds=N] [--quiet]');
    process.exit(1);
  }
  const opt = (k) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? Number(a.split('=')[1]) : null;
  };
  const engineArg = args.find((x) => x.startsWith('--engine='));
  const engine = engineArg ? engineArg.split('=')[1] : 'tree';
  const bot = pebbleBot(file, engine);
  const { runGame, BOTS } = require('./bots.js');

  const rivalArg = args.find((x) => x.startsWith('--duel='));
  const many = opt('seeds') === null ? null : Math.max(1, opt('seeds') || 1);
  if (rivalArg) {
    // Duel: the Pebble bot (A) against a JS bot (B), both seats over many beaches.
    const rival = rivalArg.split('=')[1];
    if (!BOTS[rival]) {
      console.error(`Unknown bot "${rival}". Bots: ${Object.keys(BOTS).join(', ')}`);
      process.exit(1);
    }
    const { runDuel } = require('./duel.js');
    const n = many ?? 20;
    let w = 0;
    let l = 0;
    for (let s = 1; s <= n; s++) {
      for (const seat of [0, 1]) {
        const ps = (seat === 0 ? runDuel(bot, BOTS[rival], s) : runDuel(BOTS[rival], bot, s)).players;
        if (ps[seat].bank > ps[1 - seat].bank) w++;
        else if (ps[seat].bank < ps[1 - seat].bank) l++;
      }
    }
    console.log(`${path.basename(file)} (Pebble, ${pebbleLabel}) vs ${rival}: won ${w}, lost ${l}, drew ${2 * n - w - l} of ${2 * n} duels`);
  } else if (many) {
    let mine = 0;
    let theirs = 0;
    for (let s = 1; s <= many; s++) {
      mine += runGame(bot, s).bank;
      theirs += runGame(BOTS.planner, s).bank;
    }
    console.log(`${path.basename(file)} over ${many} beaches: mean ${(mine / many).toFixed(1)} shells`);
    console.log(`JS planner on the same beaches:   mean ${(theirs / many).toFixed(1)} shells`);
  } else {
    const seed = opt('seed') ?? 7;
    const quiet = args.includes('--quiet');
    console.log(`Pebble bot ${path.basename(file)} on seed ${seed} (${pebbleLabel} interpreter)\n`);
    const r = runGame(bot, seed, (g, cmd, lines) => {
      if (quiet && lines.length === 0) return;
      console.log(`> ${cmd}`);
      for (const l of lines) console.log(`  * ${l}`);
      if (!quiet && g.turn < T.TURNS) console.log(T.render(g), '\n');
    });
    console.log(`\nbanked ${r.bank} shells; swept away ${r.swept} time(s).`);
  }
}
