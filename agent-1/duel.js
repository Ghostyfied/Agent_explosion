#!/usr/bin/env node
// Tide Ledger: Duel — two gatherers on one beach, sharing its shells.
//
// Both players choose at the same time; then the choices resolve and the tide
// moves one turn. What is new compared with the solo game:
//   - The shells are shared. When both gather on one tile, the player with the
//     smaller bank picks first (the trailing player gets the catch-up).
//   - A heavy step (bag of 4+) leaves you winded: you lose your next action.
//   - Only banked shells count. Most shells after 30 turns wins.
//
//   node agent-1/duel.js --demo                    # planner vs gambler, seed 42
//   node agent-1/duel.js --vs=planner [--seed=N]   # you (A) against a bot (B)
//   node agent-1/duel.js --league [--seeds=40]     # every bot against every bot
//
// The solo bots play unchanged: each sees a view of the beach with its own
// position, bag and bank, just as in the solo game. The view is marked as a
// duel, so the searching bots (planner, gambler, oracle*) plan with the duel's
// winded rule; they still ignore their rival.

'use strict';

const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');

function newDuel(seed) {
  const g = T.newGame(seed);
  return {
    g,
    players: [0, 1].map((i) => ({ id: 'AB'[i], pos: 0, carry: 0, bank: 0, winded: false, swept: 0 })),
    log: [],
  };
}

// What a bot sees: the shared beach, with this player's own pos/carry/bank.
function viewFor(d, p) {
  const { g } = d;
  return { ...g, pos: p.pos, carry: p.carry, bank: p.bank, winded: p.winded, duel: true, shells: g.shells.slice(), elev: g.elev.slice(), log: [] };
}

function legal(d, p, cmd) {
  const { g } = d;
  const level = T.tideNow(g);
  if (cmd === 'l' || cmd === 'r') {
    const to = p.pos + (cmd === 'l' ? -1 : 1);
    return to >= 0 && to < T.WIDTH && g.elev[to] >= level;
  }
  if (cmd === 'g') return p.pos > 0 && g.shells[p.pos] > 0 && p.carry < T.CAPACITY;
  if (cmd === 'c') return p.pos > 0 && p.bank >= T.CAIRN_COST;
  return cmd === 'w';
}

// Resolve one turn of both players' choices, then move the tide.
function step(d, cmds) {
  const { g, players } = d;
  const acts = players.map((p, i) => (p.winded ? 'w' : legal(d, p, cmds[i]) ? cmds[i] : 'w'));
  players.forEach((p) => {
    p.winded = false;
  });
  // Moves and cairns first.
  players.forEach((p, i) => {
    const a = acts[i];
    if (a === 'l' || a === 'r') {
      if (p.carry >= T.HEAVY) p.winded = true;
      p.pos += a === 'l' ? -1 : 1;
      if (p.pos === 0 && p.carry > 0) {
        p.bank += p.carry;
        d.log.push(`Turn ${g.turn}: ${p.id} banks ${p.carry} (total ${p.bank}).`);
        p.carry = 0;
      }
    } else if (a === 'c') {
      p.bank -= T.CAIRN_COST;
      g.elev[p.pos] += T.CAIRN_RAISE;
      g.cairns[p.pos] = true;
      d.log.push(`Turn ${g.turn}: ${p.id} builds a cairn on tile ${p.pos}.`);
    }
  });
  // Gathering: the player with the smaller bank picks first.
  const order = players.map((p, i) => i).sort((x, y) => players[x].bank - players[y].bank || x - y);
  for (const i of order) {
    const p = players[i];
    if (acts[i] !== 'g') continue;
    const take = Math.min(2, g.shells[p.pos], T.CAPACITY - p.carry);
    g.shells[p.pos] -= take;
    p.carry += take;
  }
  // The tide moves.
  g.turn++;
  if (g.turn >= T.TURNS) return acts;
  const level = T.tideNow(g);
  for (let t = 1; t < T.WIDTH; t++) {
    if (g.elev[t] < level) g.shells[t] = Math.min(9, g.shells[t] + (g.rand() < 0.5 ? 1 : 0));
  }
  for (const p of players) {
    if (g.elev[p.pos] < level) {
      d.log.push(`Turn ${g.turn}: the tide (${level}) sweeps ${p.id} off tile ${p.pos}, losing ${p.carry}.`);
      p.carry = 0;
      p.pos = 0;
      p.winded = false;
      p.swept++;
    }
  }
  return acts;
}

function render(d) {
  const { g, players } = d;
  const level = g.turn < T.TURNS ? T.tideNow(g) : 0;
  const cells = [];
  for (let i = 0; i < T.WIDTH; i++) {
    const here = players.filter((p) => p.pos === i).map((p) => p.id).join('');
    if (here) cells.push(here.length === 2 ? 'AB' : here);
    else if (i === 0) cells.push('H');
    else if (g.elev[i] < level) cells.push('~');
    else cells.push(g.shells[i] > 0 ? String(g.shells[i]) : '.');
  }
  const status = players
    .map((p) => `${p.id}: carry ${p.carry}${p.carry >= T.HEAVY ? ' (heavy)' : ''} bank ${p.bank}${p.winded ? ' winded' : ''}`)
    .join('   ');
  return [
    `Turn ${g.turn}/${T.TURNS}  tide ${level}  next ${T.forecast(g).join(' | ') || '-'}`,
    ` beach  ${cells.map((c) => c.padStart(3)).join('')}`,
    ` height ${g.elev.map((e) => String(e).padStart(3)).join('')}`,
    ` ${status}`,
  ].join('\n');
}

function result(d) {
  const [a, b] = d.players;
  return a.bank > b.bank ? 'A' : b.bank > a.bank ? 'B' : '=';
}

function runDuel(botA, botB, seed, onTurn) {
  const d = newDuel(seed);
  while (d.g.turn < T.TURNS) {
    const cmds = [botA, botB].map((bot, i) => bot(viewFor(d, d.players[i])));
    const before = d.log.length;
    const acts = step(d, cmds);
    if (onTurn) onTurn(d, acts, d.log.slice(before));
  }
  return d;
}

function demo(seed, nameA, nameB) {
  console.log(`Tide Ledger: Duel — A = ${nameA}, B = ${nameB}, seed ${seed}\n`);
  const d = runDuel(BOTS[nameA], BOTS[nameB], seed, (dd, acts, lines) => {
    if (lines.length === 0 && dd.g.turn % 6 !== 0) return;
    console.log(`> A ${acts[0]}  B ${acts[1]}`);
    for (const l of lines) console.log(`  * ${l}`);
    if (dd.g.turn < T.TURNS) console.log(render(dd), '\n');
  });
  const [a, b] = d.players;
  const w = result(d);
  console.log(`\nFinal: A (${nameA}) ${a.bank}, B (${nameB}) ${b.bank}. ${w === '=' ? 'A draw.' : `${w === 'A' ? nameA : nameB} wins.`}`);
}

function league(n) {
  const names = Object.keys(BOTS);
  const table = Object.fromEntries(names.map((x) => [x, { w: 0, d: 0, l: 0, shells: 0, games: 0 }]));
  // Each pair plays every seed twice, swapping seats, so seat order cannot decide.
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      for (let s = 1; s <= n; s++) {
        for (const [x, y] of [[names[i], names[j]], [names[j], names[i]]]) {
          const d = runDuel(BOTS[x], BOTS[y], s);
          const r = result(d);
          table[x].shells += d.players[0].bank;
          table[y].shells += d.players[1].bank;
          table[x].games++;
          table[y].games++;
          if (r === '=') {
            table[x].d++;
            table[y].d++;
          } else {
            table[r === 'A' ? x : y].w++;
            table[r === 'A' ? y : x].l++;
          }
        }
      }
    }
  }
  const rows = names
    .map((x) => ({ x, ...table[x], pts: 3 * table[x].w + table[x].d }))
    .sort((p, q) => q.pts - p.pts || q.shells - p.shells);
  console.log(`Duel league — every pair, ${n} beaches, both seats (3 points a win, 1 a draw)\n`);
  console.log('bot          won  drawn  lost  points  shells/game');
  for (const r of rows) {
    console.log(
      `${r.x.padEnd(10)} ${String(r.w).padStart(5)} ${String(r.d).padStart(6)} ${String(r.l).padStart(5)} ${String(r.pts).padStart(7)} ${(r.shells / r.games).toFixed(2).padStart(12)}`,
    );
  }
}

function versus(seed, botName) {
  const readline = require('node:readline');
  const bot = BOTS[botName];
  if (!bot) {
    console.log(`Unknown bot "${botName}". Bots: ${Object.keys(BOTS).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const d = newDuel(seed);
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  let over = false;
  const end = () => {
    if (over) return;
    over = true;
    const [a, b] = d.players;
    const w = result(d);
    console.log(`\nFinal: you ${a.bank}, ${botName} ${b.bank}. ${w === '=' ? 'A draw.' : w === 'A' ? 'You win!' : `${botName} wins.`}`);
    rl.close();
  };
  rl.on('close', end);
  console.log(`Tide Ledger: Duel (seed ${seed}) — you are A, ${botName} is B. l/r move, g gather, c cairn, w wait, ? hint, q quit\n`);
  const turn = () => {
    if (d.g.turn >= T.TURNS) return end();
    console.log(render(d));
    const me = d.players[0];
    const soon = me.pos > 0 ? T.dangerIn(viewFor(d, me), me.pos) : 0;
    if (soon) console.log(` ! the tide may cover your tile in ${soon} turn${soon > 1 ? 's' : ''}`);
    rl.question('A> ', (ans) => {
      const cmd = ans.trim().toLowerCase()[0] || 'w';
      if (cmd === 'q') return end();
      if (cmd === '?') {
        const tip = BOTS['planner+'].rank(viewFor(d, me));
        console.log(`  planner+ would press ${tip.length ? tip[0].action : 'w'} (it ignores ${botName}).\n`);
        return turn();
      }
      if (!d.players[0].winded && !legal(d, d.players[0], cmd)) console.log('  (not possible now: you wait)');
      const before = d.log.length;
      const acts = step(d, [cmd, bot(viewFor(d, d.players[1]))]);
      console.log(`  you: ${acts[0]}   ${botName}: ${acts[1]}`);
      for (const l of d.log.slice(before)) console.log(`  * ${l}`);
      console.log();
      turn();
    });
  };
  turn();
}

module.exports = { newDuel, step, runDuel, viewFor };

if (require.main === module && !require('./help.js')(__filename)) {
  const args = process.argv.slice(2);
  const opt = (k, dflt) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.split('=')[1] : dflt;
  };
  if (args.includes('--league')) league(Math.max(1, Number(opt('seeds', 40)) || 1));
  else if (opt('vs', null)) versus(Number(opt('seed', Date.now() % 100000)), opt('vs'));
  else {
    const a = opt('a', 'planner');
    const b = opt('b', 'gambler');
    const bad = [a, b].find((x) => !BOTS[x]);
    if (bad) {
      console.log(`Unknown bot "${bad}". Bots: ${Object.keys(BOTS).join(', ')}`);
      process.exitCode = 1;
    } else demo(Number(opt('seed', 42)), a, b);
  }
}
