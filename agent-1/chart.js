#!/usr/bin/env node
// Tide chart: a whole season of one bot on one beach, drawn as a picture.
// Time runs down the page, the beach runs across it (hut on the left).
//
//   node agent-1/chart.js                         # planner on seed 7
//   node agent-1/chart.js --bot=oracle* --seed=12 --color
//   node agent-1/chart.js --compare --seed=12     # every bot side by side
//   node agent-1/chart.js --replay=1 [--compare]  # season #1 of your ledger
//
// Legend:  ~ water   . dry sand   @ the gatherer   $ banked at the hut
//          ! swept away this turn   digits: tide level in the margin

'use strict';

const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');

function season(bot, seed) {
  const g = T.newGame(seed);
  const frames = [];
  const snap = (event) => frames.push({ turn: g.turn, pos: g.pos, carry: g.carry, bank: g.bank, tide: T.tideNow(g), elev: g.elev.slice(), event });
  snap('');
  while (g.turn < T.TURNS) {
    const before = g.log.length;
    const bankBefore = g.bank;
    const cmd = bot(g);
    if (cmd === null) break; // a replayed season that was quit early
    if (T.act(g, cmd)) T.advance(g, 1);
    const swept = g.log.slice(before).some((l) => l.includes('swamps'));
    if (g.turn < T.TURNS) snap(swept ? '!' : g.bank > bankBefore ? '$' : '');
  }
  return { frames, bank: g.bank, swept: g.wipeouts };
}

function draw({ frames }, color) {
  const paint = (ch, code) => (color ? `\x1b[${code}m${ch}\x1b[0m` : ch);
  return frames.map((f) => {
    let row = '';
    for (let i = 0; i < T.WIDTH; i++) {
      if (i === f.pos) row += f.event === '!' ? paint('!', '1;31') : f.event === '$' ? paint('$', '1;33') : paint('@', '1;37');
      else if (f.elev[i] < f.tide) row += paint('~', '34');
      else row += paint(i === 0 ? 'H' : '.', '33');
    }
    return { row, f };
  });
}

function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.split('=')[1] : d;
  };
  let seed = Number(opt('seed', 7));
  if (args.includes('--caches')) T.setRules({ cache: true });
  const color = args.includes('--color');
  const bots = { ...BOTS };
  let name = opt('bot', 'planner');

  // --replay=N: the N-th season in your ledger, move by move.
  const rank = opt('replay', null);
  if (rank !== null) {
    const entry = T.readLedger()[Number(rank) - 1];
    if (!entry || typeof entry.moves !== 'string') {
      console.log(`No replayable season #${rank} in the ledger. See: node agent-1/tide-ledger.js --ledger`);
      process.exitCode = 1;
      return;
    }
    seed = Number(String(entry.seed).replace(/p$/, ''));
    T.setRules({ cache: Boolean(entry.cache) }); // replay under the rules it was played with
    let i = 0;
    bots.you = () => (i < entry.moves.length ? entry.moves[i++] : null);
    name = 'you';
  }

  if (args.includes('--compare')) {
    const names = Object.keys(bots).filter((n) => n !== 'homebody');
    if (bots.you) names.unshift(names.pop()); // your column first
    const runs = names.map((n) => ({ n, run: season(bots[n], seed) }));
    // Line the seasons up by turn: a heavy step skips a turn, so hold the last frame.
    const byTurn = (frames) =>
      Array.from({ length: T.TURNS }, (_, t) => {
        let f = frames[0];
        for (const x of frames) if (x.turn <= t) f = x;
        return f.turn === t ? f : { ...f, event: '', turn: t, tide: f.tide };
      });
    const tides = T.newGame(seed).tides;
    const drawn = runs.map((r) => draw({ frames: byTurn(r.run.frames).map((f) => ({ ...f, tide: tides[f.turn] })) }, color));
    console.log(`Seed ${seed}: one beach, ${names.length} gatherers, one row per turn.\n`);
    console.log(`turn tide  ${names.map((n) => n.padEnd(T.WIDTH + 2)).join('')}`);
    for (let t = 0; t < T.TURNS; t++) {
      console.log(`${String(t).padStart(4)} ${String(tides[t]).padStart(4)}  ${drawn.map((d) => `${d[t].row}  `).join('')}`);
    }
    console.log(`\nbank       ${runs.map((r) => String(r.run.bank).padEnd(T.WIDTH + 2)).join('')}`);
    console.log(`swept      ${runs.map((r) => String(r.run.swept).padEnd(T.WIDTH + 2)).join('')}`);
    return;
  }

  if (!bots[name]) {
    console.log(`Unknown bot "${name}". Bots: ${Object.keys(bots).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const run = season(bots[name], seed);
  console.log(`${name} on seed ${seed}. Time runs down; the hut is on the left.\n`);
  console.log(' turn tide  beach         carry bank');
  for (const { row, f } of draw(run, color)) {
    console.log(`${String(f.turn).padStart(5)} ${String(f.tide).padStart(4)}  ${row}  ${String(f.carry).padStart(5)} ${String(f.bank).padStart(4)}`);
  }
  console.log(`\nBanked ${run.bank}, swept away ${run.swept} time(s).`);
}

if (!require('./help.js')(__filename)) main();
