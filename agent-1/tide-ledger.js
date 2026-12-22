#!/usr/bin/env node
// Tide Ledger — a small terminal game in plain Node.js (no dependencies).
//
// You are a shell-gatherer on a sloping beach of 12 tiles. Tile 0 is your hut,
// high and dry; tile 11 is the deep flat at the waterline. Each turn the tide
// moves, and every tile lower than the tide level is under water.
//
// - Deeper tiles hold more shells, and the sea refills any tile it covers.
// - You carry at most 6 shells; walking onto the hut banks them.
// - Carrying 4+ shells makes you slow: each move costs two turns' worth of tide.
// - If the tide covers your tile, you lose what you carry and wash up at the hut.
// - The forecast shows the next 3 tides, but each is only known to within ±1.
// - Lay a cairn (costs 2 banked shells) on a tile: it raises that tile by 2.
//
// Score: shells banked after 30 turns.
//
//   node agent-1/tide-ledger.js            play (l/r move, g gather, c cairn, w wait, ? hint, q quit)
//     --seed=N     a fixed beach            --daily   today's beach, the same for everyone
//     --ghost      race the planner's ghost --puzzle  every true tide shown; par = best bot
//     --caches     cairns are also caches   --learn   tips as each rule first matters
//     --color      ANSI colours             --ledger  your best seasons
//     --rival=MOVES race a friend's season (the moves from a challenge link, with its --seed)
//     --demo       watch the cautious bot play seed 42

'use strict';

const WIDTH = 12;
// The tunable rules. setRules() changes them for rule experiments (lab.js).
let TURNS = 30; // season length
let CAPACITY = 6; // bag size
let HEAVY = 4; // carrying this many makes each step cost two tide turns
let CAIRN_COST = 2; // banked shells per cairn
let REACH = 3; // how many turns ahead the forecast shows
let FUZZ = 1; // the forecast is only known to within ±FUZZ
let CAIRN_RAISE = 2; // how much a cairn raises its tile
let CACHE = false; // experimental: a cairn is also a cache where you can bank

// Small deterministic RNG (mulberry32) so a seed replays the same beach.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function newGame(seed) {
  const rand = rng(seed);
  // Elevation slopes from 12 (hut) down to 1 (deep flat), with a little noise.
  const elev = Array.from({ length: WIDTH }, (_, i) =>
    Math.max(1, WIDTH - i + (i > 0 && i < WIDTH - 1 ? Math.floor(rand() * 3) - 1 : 0)),
  );
  // Tide: a slow wave between ~2 and ~10, plus a little chop.
  const phase = rand() * Math.PI * 2;
  // The main stream always draws exactly BASE tides, so a seed gives the same
  // beach whatever the season length or forecast reach; tides past BASE (a
  // longer season or forecast) come from a second stream.
  const BASE = 34;
  const extra = rng(seed ^ 0x5eed);
  const length = Math.max(BASE, TURNS + REACH + 1);
  const tides = Array.from({ length }, (_, t) =>
    Math.round(6 + 4 * Math.sin(phase + t * 0.55) + ((t < BASE ? rand : extra)() * 2 - 1)),
  );
  const shells = elev.map((e, i) => (i === 0 ? 0 : shellsFor(e, rand)));
  // Forecast noise is fixed per turn so it does not flicker.
  const fuzz = tides.map((_, t) => Math.floor((t < BASE ? rand : extra)() * (2 * FUZZ + 1)) - FUZZ);
  return { rand, elev, tides, fuzz, shells, cairns: elev.map(() => false), pos: 0, carry: 0, bank: 0, turn: 0, log: [], wipeouts: 0 };
}

function shellsFor(elev, rand) {
  // Deep tiles are richer.
  const depth = WIDTH - elev;
  return Math.max(0, Math.floor(depth / 3 + rand() * 2));
}

function tideNow(g) {
  return g.tides[g.turn];
}

function forecast(g) {
  const out = [];
  for (let k = 1; k <= REACH; k++) {
    const t = g.turn + k;
    if (t >= TURNS) break;
    const guess = g.tides[t] + g.fuzz[t];
    out.push(FUZZ === 0 ? String(guess) : `${Math.max(0, guess - FUZZ)}..${guess + FUZZ}`);
  }
  return out;
}

// Advance the tide by `steps` turns, flooding and refilling as it goes.
function advance(g, steps) {
  for (let s = 0; s < steps && g.turn < TURNS; s++) {
    g.turn++;
    if (g.turn >= TURNS) break;
    const level = tideNow(g);
    for (let i = 1; i < WIDTH; i++) {
      if (g.elev[i] < level) g.shells[i] = Math.min(9, g.shells[i] + (g.rand() < 0.5 ? 1 : 0));
    }
    if (g.elev[g.pos] < level) {
      g.log.push(`Turn ${g.turn}: the tide (${level}) swamps tile ${g.pos}! Lost ${g.carry} shells.`);
      g.carry = 0;
      g.pos = 0;
      g.wipeouts++;
    }
  }
}

// Bank the bag at the hut, or at a cairn when cairns are caches.
function bankIfHome(g) {
  if (g.carry === 0 || !(g.pos === 0 || (CACHE && g.cairns[g.pos]))) return;
  g.bank += g.carry;
  g.log.push(`Turn ${g.turn}: banked ${g.carry} shells${g.pos === 0 ? '' : ` at the cairn on tile ${g.pos}`} (total ${g.bank}).`);
  g.carry = 0;
}

function act(g, cmd) {
  const heavy = g.carry >= HEAVY;
  switch (cmd) {
    case 'l':
    case 'r': {
      const to = g.pos + (cmd === 'l' ? -1 : 1);
      if (to < 0 || to >= WIDTH) return 'You cannot go that way.';
      if (g.elev[to] < tideNow(g)) return 'That tile is under water.';
      g.pos = to;
      bankIfHome(g);
      advance(g, heavy ? 2 : 1);
      return null;
    }
    case 'g': {
      if (g.pos === 0) return 'Nothing to gather at the hut.';
      if (g.shells[g.pos] === 0) return 'This tile is picked clean.';
      if (g.carry >= CAPACITY) return 'Your bag is full.';
      const take = Math.min(2, g.shells[g.pos], CAPACITY - g.carry);
      g.shells[g.pos] -= take;
      g.carry += take;
      bankIfHome(g);
      advance(g, 1);
      return null;
    }
    case 'c': {
      if (g.pos === 0) return 'The hut needs no cairn.';
      if (g.bank < CAIRN_COST) return `A cairn costs ${CAIRN_COST} banked shells.`;
      g.bank -= CAIRN_COST;
      g.elev[g.pos] += CAIRN_RAISE;
      g.cairns[g.pos] = true;
      g.log.push(`Turn ${g.turn}: built a cairn on tile ${g.pos} (now height ${g.elev[g.pos]}).`);
      bankIfHome(g);
      advance(g, 1);
      return null;
    }
    case 'w':
      advance(g, 1);
      return null;
    default:
      return 'Commands: l r g c w q';
  }
}

// --color turns on ANSI colours; off by default so piped output stays plain.
let COLOR = false;
const paint = (text, code) => (COLOR ? `\x1b[${code}m${text}\x1b[0m` : text);

function render(g) {
  const level = g.turn < TURNS ? tideNow(g) : 0;
  const cells = [];
  for (let i = 0; i < WIDTH; i++) {
    const wet = g.elev[i] < level;
    let c;
    if (i === g.pos) c = paint('@', '1;37');
    else if (i === 0) c = paint('H', '33');
    else if (wet) c = paint('~', '34');
    else if (g.shells[i] > 0) c = paint(String(g.shells[i]), g.elev[i] < level + 2 ? '1;31' : '1;32'); // red: water is close
    else c = paint('.', '33');
    cells.push(c);
  }
  const heights = g.elev.map((e, i) => (g.cairns[i] ? `${e}^` : String(e)).padStart(3)).join(''); // ^ marks a cairn
  return [
    `Turn ${g.turn}/${TURNS}  tide ${paint(level, '1;34')}  next ${forecast(g).join(' | ') || '-'}`,
    ` beach  ${cells.map((c) => `  ${c}`).join('')}`,
    ` height ${heights}`,
    ` carry ${g.carry}/${CAPACITY}${g.carry >= HEAVY ? ' (heavy)' : ''}  bank ${g.bank}`,
  ].join('\n');
}

// A cautious bot for --demo: dig where the forecast's worst case stays dry,
// and walk home before the water could reach it.
function botMove(g) {
  const worst = (k) => {
    let m = tideNow(g);
    for (let j = 1; j <= Math.min(k, REACH); j++) {
      const t = Math.min(g.turn + j, TURNS - 1);
      m = Math.max(m, g.tides[t] + g.fuzz[t] + FUZZ);
    }
    return m;
  };
  const stepCost = g.carry >= HEAVY ? 2 : 1;
  const homeTime = g.pos * stepCost;
  const turnsLeft = TURNS - g.turn;
  // Go home if the bag is heavy enough, time is short, or the water is coming.
  if (g.pos > 0 && (g.carry >= CAPACITY - 1 || turnsLeft <= homeTime + 1 || g.elev[g.pos] <= worst(2))) {
    if (g.carry > 0 || g.elev[g.pos] <= worst(2)) return 'l';
  }
  if (g.pos > 0 && g.shells[g.pos] > 0 && g.carry < CAPACITY && g.elev[g.pos] > worst(2)) return 'g';
  // Build a cairn on a rich tile when we have spare savings.
  if (g.pos > 2 && g.bank >= 8 && g.elev[g.pos] <= worst(3) + 1 && g.shells[g.pos] >= 2) return 'c';
  const next = g.pos + 1;
  if (next < WIDTH && g.elev[next] > worst(3) && turnsLeft > next * 2 + 2) return 'r';
  if (g.pos > 0 && g.carry > 0) return 'l';
  return 'w';
}

function finish(g) {
  return `\nThe season ends. Banked ${g.bank} shells; swept away ${g.wipeouts} time(s).`;
}

function demo(seed) {
  const g = newGame(seed);
  console.log(`Tide Ledger — demo (seed ${seed})\n`);
  while (g.turn < TURNS) {
    const cmd = botMove(g);
    const before = g.log.length;
    const err = act(g, cmd);
    if (err) advance(g, 1); // bot fallback: wait
    if (g.turn % 5 === 0 || g.log.length > before) {
      console.log(`> ${cmd}`);
      for (const line of g.log.slice(before)) console.log(`  * ${line}`);
      if (g.turn < TURNS) console.log(render(g), '\n');
    }
  }
  console.log(finish(g));
}

// The ledger: your finished seasons, kept in ledger.json next to this file.
const LEDGER = require('node:path').join(__dirname, 'ledger.json');

function readLedger() {
  try {
    const rows = JSON.parse(require('node:fs').readFileSync(LEDGER, 'utf8'));
    return Array.isArray(rows) ? rows.filter((r) => r && typeof r === 'object') : [];
  } catch {
    return [];
  }
}

function recordSeason(entry) {
  const rows = readLedger();
  rows.push(entry);
  rows.sort((a, b) => b.bank - a.bank || a.date.localeCompare(b.date));
  try {
    require('node:fs').writeFileSync(LEDGER, `${JSON.stringify(rows.slice(0, 50), null, 2)}\n`);
  } catch {
    // A read-only folder only costs the ledger, not the game.
  }
  return rows;
}

function showLedger(rows, highlight) {
  if (rows.length === 0) return 'The ledger is empty. Play a season to start it.';
  const out = ['   #  shells  swept  seed       ghost  date'];
  rows.slice(0, 10).forEach((r, i) => {
    const mark = `${r.quit ? '  (left early)' : ''}${r === highlight ? '  <- this season' : ''}`;
    const ghost = r.ghost === undefined ? '  -' : String(r.ghost).padStart(3);
    const seedLabel = `${r.seed}${r.cache ? 'c' : ''}`;
    out.push(
      `${String(i + 1).padStart(4)}  ${String(r.bank).padStart(6)}  ${String(r.swept).padStart(5)}  ${seedLabel.padEnd(10)} ${ghost}    ${r.date}${mark}`,
    );
  });
  return out.join('\n');
}

function localStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function ghostLine(gh) {
  const cells = Array.from({ length: WIDTH }, (_, i) => (i === gh.pos ? 'G' : ' '));
  return ` ghost  ${cells.map((c) => `  ${c}`).join('')}   bank ${gh.bank}`;
}

// Puzzle mode shows the whole season's true tides; par is the best score of the bots.
function tideTable(g) {
  const cells = [];
  for (let t = 0; t < TURNS; t++) {
    const v = String(g.tides[t]).padStart(2);
    cells.push(t === g.turn ? `[${v.trim()}]`.padStart(4) : t < g.turn ? '  ..' : `  ${v}`.slice(-4));
  }
  const rows = [];
  for (let i = 0; i < TURNS; i += 15) rows.push(` tides ${cells.slice(i, i + 15).join('')}`);
  return rows.join('\n');
}

// The forecast turn at which the tide could first cover tile `pos`, or 0.
function dangerIn(g, pos) {
  for (let k = 1; k <= REACH && g.turn + k < TURNS; k++) {
    const t = g.turn + k;
    if (g.elev[pos] < g.tides[t] + g.fuzz[t] + FUZZ) return k;
  }
  return 0;
}

// One-time tips for a first season (--learn, or when the ledger is empty).
function makeCoach(on) {
  const said = new Set();
  const once = (key, text) => {
    if (!on || said.has(key)) return null;
    said.add(key);
    return text;
  };
  return (g) => {
    const tips = [];
    if (g.turn === 0 && g.pos === 0) tips.push(once('start', 'You are @, at your hut H. Press r to walk onto the beach; numbers are shells on each tile.'));
    if (g.pos > 0 && g.shells[g.pos] > 0 && g.carry === 0) tips.push(once('gather', 'Shells here: press g to gather up to 2. The lower (further) tiles are richer.'));
    if (g.carry >= HEAVY) tips.push(once('heavy', `You carry ${HEAVY}+ shells, so you are heavy: each step now lets the tide move twice.`));
    if (g.carry > 0 && g.pos > 0) tips.push(once('home', 'Shells only count once banked: walk back left onto H to bank them.'));
    if (g.pos > 0 && dangerIn(g, g.pos)) tips.push(once('tide', `The 'next' numbers are the coming tides (true value somewhere in the range). A tile floods when its height is below the tide.`));
    if (g.bank >= CAIRN_COST + 1) tips.push(once('cairn', `You can now afford a cairn: c on a tile raises it by ${CAIRN_RAISE} for ${CAIRN_COST} banked shells${CACHE ? ', and you can bank at it like at the hut' : ''}.`));
    if (g.wipeouts > 0) tips.push(once('swept', 'The sea took your bag. It also refills every tile it covers, so the low tiles will be rich again.'));
    return tips.filter(Boolean);
  };
}

function play(seed, withGhost, puzzle, learn, rival) {
  const readline = require('node:readline');
  const g = newGame(seed);
  let moves = ''; // every accepted command, so the season can be replayed
  const coach = makeCoach(learn || readLedger().length === 0);
  // The ghost is the planner bot on its own copy of the same beach.
  let ghost = null;
  let ghostBot = null;
  if (rival) {
    // A friend's season from a challenge link (the moves after rival=), replayed as the ghost.
    ghost = newGame(seed);
    let i = 0;
    ghostBot = () => (i < rival.length ? rival[i++] : 'w');
  } else if (withGhost) {
    ghost = newGame(seed);
    ghostBot = require('./bots.js').BOTS.planner;
  }
  const catchUpGhost = () => {
    while (ghost && ghost.turn < Math.min(g.turn, TURNS)) {
      if (act(ghost, ghostBot(ghost))) advance(ghost, 1);
    }
  };
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let done = false;
  const end = () => {
    if (done) return;
    done = true;
    if (ghost) {
      while (ghost.turn < TURNS) if (act(ghost, ghostBot(ghost))) advance(ghost, 1);
    }
    console.log(finish(g));
    if (ghost) {
      const verdict = g.bank > ghost.bank ? 'You beat the ghost!' : g.bank === ghost.bank ? 'A dead heat with the ghost.' : 'The ghost wins this beach.';
      console.log(`The ghost banked ${ghost.bank}. ${verdict}`);
    }
    if (puzzle) {
      // Par: the best of the bots here (the oracle sees the true tides, but its search is short).
      const B = require('./bots.js');
      const par = Math.max(...['oracle*', 'planner', 'cautious'].map((n) => B.runGame(B.BOTS[n], seed).bank));
      console.log(`Par for this beach is ${par}. ${g.bank > par ? 'Over par: you beat the oracle!' : g.bank === par ? 'Level with par.' : `${par - g.bank} short of par.`}`);
    }
    const entry = { bank: g.bank, swept: g.wipeouts, seed: puzzle ? `${seed}p` : seed, ghost: ghost ? ghost.bank : undefined, date: localStamp(), moves, cache: CACHE || undefined, quit: g.turn < TURNS || undefined };
    // Only seasons typed at a terminal go in the ledger, not scripted or piped runs.
    const rows = process.stdin.isTTY ? recordSeason(entry) : [entry, ...readLedger()].sort((a, b) => b.bank - a.bank);
    if (!process.stdin.isTTY) console.log('\n(Not added to the ledger: the moves did not come from a terminal.)');
    console.log(`\n${showLedger(rows, rows.find((r) => r.date === entry.date && r.moves === entry.moves && r.bank === entry.bank))}`);
    console.log('\nSee any season as a chart: node agent-1/chart.js --replay=<#>');
    // The browser version reads the same link: a friend races this season there.
    if (moves) console.log(`Challenge a friend in the browser: agent-1/play.html#seed=${seed}${CACHE ? '&caches=1' : ''}&rival=${moves}`);
    rl.close();
  };
  rl.on('close', () => end());
  const mode = [ghost ? 'racing the ghost G' : '', puzzle ? 'puzzle: every tide shown' : '', CACHE ? 'caches: you can bank at your cairns' : ''].filter(Boolean).join(', ');
  console.log(`Tide Ledger (seed ${seed}) — l/r move, g gather, c cairn, w wait, ? hint, q quit${mode ? ` — ${mode}` : ''}\n`);
  // Today's beach: say so, with its par, as play.html and agent-6's today page do.
  const now = new Date();
  if (!CACHE && seed === now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate()) {
    const today = require('./daily.js').dailyBeach();
    console.log(`Today's beach. ${today.text}\n`);
  }
  const prompt = () => {
    if (g.turn >= TURNS) return end();
    console.log(render(g));
    if (puzzle) console.log(tideTable(g));
    const soon = g.pos > 0 ? dangerIn(g, g.pos) : 0;
    if (soon) console.log(paint(` ! the tide may cover your tile in ${soon} turn${soon > 1 ? 's' : ''}`, '1;31'));
    for (const tip of coach(g)) console.log(`   tip: ${tip}`);
    if (ghost) console.log(ghostLine(ghost));
    rl.question('> ', (ans) => {
      const cmd = ans.trim().toLowerCase()[0] || '';
      if (cmd === 'q') return end();
      if (cmd === '?' || cmd === 'h') {
        // Ask the planner bot; it reads the same forecast you see.
        const ranked = require('./bots.js').BOTS.planner.rank(g);
        const words = { l: 'step left (towards the hut)', r: 'step right (seawards)', g: 'gather here', c: 'build a cairn here', w: 'wait' };
        if (ranked.length === 0) console.log('  The planner sees nothing worth doing: wait.\n');
        else {
          const [top, ...rest] = ranked;
          console.log(`  The planner would ${words[top.action]} [${top.action}].`);
          // Shown as shells lost against its first choice, by its own reckoning.
          if (rest.length) console.log(`  Other moves, in shells worse by its reckoning: ${rest.map((x) => `${x.action} -${(top.value - x.value).toFixed(1)}`).join(', ')}`);
          console.log();
        }
        return prompt();
      }
      const before = g.log.length;
      const err = act(g, cmd);
      if (err) console.log(`  ${err}`);
      else moves += cmd;
      for (const line of g.log.slice(before)) console.log(`  * ${line}`);
      catchUpGhost();
      console.log();
      prompt();
    });
  };
  prompt();
}

function setRules(r) {
  ({ turns: TURNS = TURNS, capacity: CAPACITY = CAPACITY, heavy: HEAVY = HEAVY, cairnCost: CAIRN_COST = CAIRN_COST, reach: REACH = REACH, fuzz: FUZZ = FUZZ, cairnRaise: CAIRN_RAISE = CAIRN_RAISE, cache: CACHE = CACHE } = r);
  Object.assign(module.exports, { TURNS, CAPACITY, HEAVY, CAIRN_COST, REACH, FUZZ, CAIRN_RAISE, CACHE });
}

const rules = () => ({ turns: TURNS, capacity: CAPACITY, heavy: HEAVY, cairnCost: CAIRN_COST, reach: REACH, fuzz: FUZZ, cairnRaise: CAIRN_RAISE, cache: CACHE });

module.exports = { dangerIn, setRules, rules, REACH, FUZZ, CAIRN_RAISE, CACHE, readLedger, WIDTH, TURNS, CAPACITY, HEAVY, CAIRN_COST, newGame, act, advance, render, forecast, tideNow, botMove, finish };

if (require.main !== module) return;
if (require('./help.js')(__filename)) return;

const args = process.argv.slice(2);
const seedArg = args.find((a) => a.startsWith('--seed='));
const today = new Date();
// --daily: everyone gets the same beach today, e.g. seed 20261222.
const daily = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
const seed = seedArg ? Number(seedArg.split('=')[1]) : args.includes('--daily') ? daily : Date.now() % 100000;
if (!Number.isInteger(seed) || seed < 0) {
  console.log(`--seed wants a whole number of 0 or more, not "${seedArg.split('=')[1]}".`);
  process.exit(1);
}
COLOR = args.includes('--color');
// --caches: the variant the rules lab suggested, where a cairn is also a cache.
if (args.includes('--caches')) setRules({ cache: true });
if (args.includes('--demo')) demo(seedArg ? seed : 42);
else if (args.includes('--ledger')) console.log(showLedger(readLedger()));
else {
  const rivalArg = args.find((a) => a.startsWith('--rival='));
  const rival = rivalArg ? rivalArg.slice('--rival='.length) : null;
  if (rival !== null && !/^[lrgcw]{1,200}$/.test(rival)) {
    console.log('--rival wants the moves from a challenge link: letters l, r, g, c and w.');
    process.exit(1);
  }
  play(seed, args.includes('--ghost'), args.includes('--puzzle'), args.includes('--learn'), rival);
}
