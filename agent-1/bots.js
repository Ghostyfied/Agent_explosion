#!/usr/bin/env node
// Tide Ledger bots and a tournament.
//
// Every bot sees only what a human player sees: the beach, the current tide
// and the fuzzy 3-turn forecast. None of them peeks at the true future tides.
//
//   node agent-1/bots.js                 # tournament over 100 seeds
//   node agent-1/bots.js --seeds=500     # more seeds
//   node agent-1/bots.js --watch=planner --seed=7   # watch one bot play one beach
//   node agent-1/bots.js --watch=oracle* --speed=300 # animated, in a terminal

'use strict';

const T = require('./tide-ledger.js');

// What the player knows about turn t: exact for now, a ±1 range for the next 3,
// nothing beyond. `pessimism` picks where in the range a bot plans.
function knownTide(g, t, pessimism) {
  if (t <= g.turn) return T.tideNow(g);
  if (t - g.turn <= T.REACH && t < T.TURNS) return g.tides[t] + g.fuzz[t] + pessimism * T.FUZZ;
  return null; // unknown
}

// --- bot 1: always gathers on the first tile, never ventures --------------
function homebody(g) {
  if (g.pos === 0) return 'r';
  if (g.carry >= 2 || g.shells[1] === 0) return g.carry > 0 ? 'l' : 'w';
  return 'g';
}

// --- bot 2: the cautious bot that ships with --demo -----------------------
const cautious = T.botMove;

// --- bot 3: a planner that searches action sequences over a light model ----
const ACTIONS = ['l', 'r', 'g', 'w', 'c'];

function snapshot(g) {
  return {
    pos: g.pos,
    carry: g.carry,
    bank: g.bank,
    turn: g.turn,
    shells: g.shells.slice(),
    elev: g.elev.slice(),
    cairns: g.cairns.slice(),
    duel: Boolean(g.duel),
    winded: Boolean(g.winded),
    swept: 0,
  };
}

// Mirror of the engine's rules, with tides taken from the forecast.
function simulate(s, cmd, tideAt) {
  const heavy = s.carry >= T.HEAVY;
  const now = tideAt(s.turn);
  let steps = 1;
  // Duel rule: a winded player can only wait this turn.
  if (s.duel && s.winded) {
    if (cmd !== 'w') return null;
    s.winded = false;
  }
  if (cmd === 'l' || cmd === 'r') {
    const to = s.pos + (cmd === 'l' ? -1 : 1);
    if (to < 0 || to >= T.WIDTH || s.elev[to] < now) return null;
    s.pos = to;
    if (heavy && s.duel) s.winded = true; // duel: lose the next action instead
    else if (heavy) steps = 2;
  } else if (cmd === 'g') {
    if (s.pos === 0 || s.shells[s.pos] === 0 || s.carry >= T.CAPACITY) return null;
    const take = Math.min(2, s.shells[s.pos], T.CAPACITY - s.carry);
    s.shells[s.pos] -= take;
    s.carry += take;
  } else if (cmd === 'c') {
    if (s.pos === 0 || s.bank < T.CAIRN_COST) return null;
    s.bank -= T.CAIRN_COST;
    s.elev[s.pos] += T.CAIRN_RAISE;
    s.cairns[s.pos] = true;
  }
  if (s.pos === 0 || (T.CACHE && s.cairns[s.pos])) {
    s.bank += s.carry;
    s.carry = 0;
  }
  for (let k = 0; k < steps && s.turn < T.TURNS; k++) {
    s.turn++;
    if (s.turn >= T.TURNS) break;
    const level = tideAt(s.turn);
    if (s.elev[s.pos] < level) {
      s.swept++;
      s.carry = 0;
      s.pos = 0;
      s.winded = false;
    }
  }
  return s;
}

// Score a leaf: banked shells count fully; carried shells count only if the
// walk home fits in the season, discounted by how far and how low we stand.
function evaluate(s, unknownTide) {
  const left = T.TURNS - s.turn;
  const stepCost = s.carry >= T.HEAVY ? 2 : 1;
  let home = s.pos;
  if (T.CACHE) for (let i = 1; i < T.WIDTH; i++) if (s.cairns[i]) home = Math.min(home, Math.abs(i - s.pos));
  const walk = home * stepCost;
  let carried = 0;
  if (walk <= left) {
    const exposed = s.elev[s.pos] < unknownTide ? 0.55 : 0.95;
    carried = s.carry * exposed * (1 - walk / 40);
  }
  // A little pull towards rich, reachable tiles so an empty bag still moves.
  let lure = 0;
  for (let i = 1; i < T.WIDTH; i++) {
    const d = Math.abs(i - s.pos);
    if (s.shells[i] > 0 && i * 2 + d < left) lure = Math.max(lure, s.shells[i] / (3 + d));
  }
  return s.bank + carried + 0.3 * lure - 4 * s.swept;
}

function makePlanner({ depth = 5, pessimism = 1, unknownTide = 9, oracle = false, tieBreak = false } = {}) {
  // rank(g): every legal first action with the value of its best line, best first.
  const rank = (g) => {
    const tideAt = (t) => {
      if (oracle) return g.tides[Math.min(t, T.TURNS - 1)]; // cheats: sees the true tides
      const k = knownTide(g, t, pessimism);
      return k === null ? unknownTide : k;
    };
    const search = (s, d) => {
      if (d === 0 || s.turn >= T.TURNS) return evaluate(s, unknownTide);
      let top = -Infinity;
      for (const a of ACTIONS) {
        const n = simulate({ ...s, shells: s.shells.slice(), elev: s.elev.slice(), cairns: s.cairns.slice() }, a, tideAt);
        if (n) top = Math.max(top, search(n, d - 1));
      }
      return top === -Infinity ? evaluate(s, unknownTide) : top;
    };
    const out = [];
    for (const a of ACTIONS) {
      const n = simulate(snapshot(g), a, tideAt);
      // tieBreak: among equal lines, prefer the first step that looks best now.
      if (n) out.push({ action: a, value: search(n, depth - 1), now: tieBreak ? evaluate(n, unknownTide) : 0 });
    }
    // A stable sort keeps the ACTIONS order on ties, as the original loop did.
    return out.sort((x, y) => y.value - x.value || (Math.abs(y.value - x.value) < 1e-9 ? y.now - x.now : 0));
  };
  const planner = (g) => {
    const r = rank(g);
    return r.length ? r[0].action : 'w';
  };
  planner.rank = rank;
  return planner;
}

const BOTS = {
  homebody,
  cautious,
  planner: makePlanner({ depth: 6 }),
  gambler: makePlanner({ pessimism: -1, unknownTide: 6 }),
  // The planner, but on equal lines it takes the step that looks best now,
  // instead of the first in l-r-g-w-c order (which made it pace in duels).
  'planner+': makePlanner({ depth: 6, tieBreak: true }),
};

// A cheat, kept apart: it sees the true future tides. It shows the ceiling,
// and so how much the forecast's fuzz and short reach cost the others.
BOTS['oracle*'] = makePlanner({ depth: 7, oracle: true, unknownTide: 0 });

// --with=<file.js>: enter bots of your own (see my-bots/template.js). Any
// tool that loads this module picks them up, the duel league included.
for (const a of process.argv.slice(2).filter((x) => x.startsWith('--with='))) {
  const file = require('node:path').resolve(a.slice('--with='.length));
  const bot = require(file);
  if (typeof bot !== 'function') throw new Error(`${file} must export a function (see my-bots/template.js)`);
  BOTS[require('node:path').basename(file, '.js')] = bot;
}

// The champion bred by evolve.js joins once it exists.
try {
  const champ = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'champion.json'), 'utf8'));
  BOTS.evolved = require('./evolve.js').genomeBot(champ.genes);
} catch {
  // No champion yet: run `node agent-1/evolve.js` to breed one.
}
try {
  const duelist = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'duelist.json'), 'utf8'));
  BOTS.duelist = require('./evolve.js').genomeBot(duelist.genes);
} catch {
  // No duelist yet: run `node agent-1/evolve.js --duel` to breed one.
}
try {
  const cacher = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, 'cacher.json'), 'utf8'));
  BOTS.cacher = require('./evolve.js').genomeBot(cacher.genes); // bred under --caches
} catch {
  // No cacher yet: run `node agent-1/evolve.js --caches` to breed one.
}

function runGame(bot, seed, onTurn) {
  const g = T.newGame(seed);
  while (g.turn < T.TURNS) {
    const cmd = bot(g);
    const before = g.log.length;
    const err = T.act(g, cmd);
    if (err) T.advance(g, 1);
    if (onTurn) onTurn(g, cmd, g.log.slice(before));
  }
  return { bank: g.bank, swept: g.wipeouts };
}

function tournament(n) {
  console.log(`Tide Ledger tournament — ${n} beaches, same seeds for every bot\n`);
  const rows = [];
  const totals = {};
  for (const name of Object.keys(BOTS)) totals[name] = [];
  for (let seed = 1; seed <= n; seed++) {
    for (const [name, bot] of Object.entries(BOTS)) totals[name].push(runGame(bot, seed));
  }
  for (const [name, res] of Object.entries(totals)) {
    const banks = res.map((r) => r.bank).sort((a, b) => a - b);
    const mean = banks.reduce((a, b) => a + b, 0) / banks.length;
    const swept = res.reduce((a, r) => a + r.swept, 0) / res.length;
    rows.push({ name, mean, median: banks[Math.floor(banks.length / 2)], best: banks[banks.length - 1], swept });
  }
  rows.sort((a, b) => b.mean - a.mean);
  console.log('(* oracle cheats: it sees the true tides; it marks the ceiling)\n');
  console.log('bot        mean  median  best  swept/game');
  for (const r of rows) {
    console.log(
      `${r.name.padEnd(9)} ${r.mean.toFixed(1).padStart(5)} ${String(r.median).padStart(7)} ${String(r.best).padStart(5)} ${r.swept.toFixed(2).padStart(11)}`,
    );
  }
  // Head to head: how often does each bot beat the cautious demo bot?
  console.log('\nbeats "cautious" on:');
  for (const name of Object.keys(BOTS)) {
    if (name === 'cautious') continue;
    let wins = 0;
    for (let i = 0; i < n; i++) if (totals[name][i].bank > totals.cautious[i].bank) wins++;
    console.log(`  ${name.padEnd(9)} ${wins}/${n} beaches`);
  }
}

// Watch one bot. On a terminal, --speed=<ms> animates it in place, one frame
// per action; piped output (or --speed=0) prints every frame in sequence.
function watch(name, seed, speed) {
  const bot = BOTS[name];
  if (!bot) {
    console.log(`Unknown bot "${name}". Bots: ${Object.keys(BOTS).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const frames = [];
  const r = runGame(bot, seed, (g, cmd, lines) => {
    const text = [`> ${cmd}`, ...lines.map((l) => `  * ${l}`)];
    if (g.turn < T.TURNS) text.push(T.render(g));
    frames.push(text.join('\n'));
  });
  const head = `Watching ${name} on seed ${seed}`;
  const tail = `${name} banked ${r.bank} shells; swept away ${r.swept} time(s).`;
  if (!process.stdout.isTTY || !speed) {
    console.log(`${head}\n`);
    for (const f of frames) console.log(f, '\n');
    console.log(`\n${tail}`);
    return;
  }
  let i = 0;
  const tick = () => {
    process.stdout.write(`\x1b[2J\x1b[H${head}  (frame ${i + 1}/${frames.length})\n\n${frames[i]}\n`);
    i++;
    if (i < frames.length) setTimeout(tick, speed);
    else console.log(`\n${tail}`);
  };
  tick();
}

module.exports = { BOTS, runGame, makePlanner };

if (require.main === module && !require('./help.js')(__filename)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.split('=')[1] : d;
  };
  if (args.includes('--caches')) T.setRules({ cache: true });
  const w = opt('watch', null);
  if (w) watch(w, Number(opt('seed', 7)), Number(opt('speed', 0)));
  else tournament(Math.max(1, Number(opt('seeds', 100)) || 1));
}
