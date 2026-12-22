#!/usr/bin/env node
// Breed a beachcomber: a genetic algorithm evolves the knobs of a simple
// rule-based Tide Ledger bot. It trains on one set of beaches and is judged
// on beaches it has never seen. The winner is saved to champion.json, and
// bots.js then enters it in the tournament as "evolved".
//
//   node agent-1/evolve.js                         # 30 generations
//   node agent-1/evolve.js --gens=60 --pop=40 --seed=5
//   node agent-1/evolve.js --duel                  # breed a duelist (duelist.json)
//   node agent-1/evolve.js --caches                # breed under the cache rule (cacher.json)

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide-ledger.js');

// The genome: each gene has a range; the bot below reads them.
const GENES = {
  margin: [-1, 3], // how far above the worst forecast tide a tile must stand
  bagFull: [1, 6], // go home once carrying this many
  lookahead: [1, 3], // forecast turns to trust
  pessimism: [-1, 1], // where in the ±1 forecast band to plan
  slack: [0, 6], // spare turns kept for the walk home
  greed: [0, 1], // 0: nearest shells, 1: richest shells
  cairnAt: [2, 20], // build a cairn when the bank holds this many
  cacheDepth: [1, 11], // with --caches: build the first cairn (a cache) this far out
};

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

function genomeBot(gn) {
  return (g) => {
    const look = Math.round(gn.lookahead);
    let worst = T.tideNow(g);
    for (let k = 1; k <= Math.min(look, T.REACH) && g.turn + k < T.TURNS; k++) {
      const t = g.turn + k;
      worst = Math.max(worst, g.tides[t] + g.fuzz[t] + Math.round(gn.pessimism) * T.FUZZ);
    }
    const safe = (i) => g.elev[i] >= worst + Math.round(gn.margin);
    const left = T.TURNS - g.turn;
    // Where to bank: the hut, or (with caches) the nearest dry cairn.
    let bankAt = 0;
    if (T.CACHE) {
      for (let i = 1; i < T.WIDTH; i++) if (g.cairns[i] && safe(i) && Math.abs(i - g.pos) < Math.abs(bankAt - g.pos)) bankAt = i;
    }
    const goBank = bankAt > g.pos ? 'r' : 'l';
    const walk = Math.abs(g.pos - bankAt) * (g.carry >= T.HEAVY ? 2 : 1);
    if (g.pos > 0 && !safe(g.pos)) return 'l';
    // (Without caches this is the original rule: head home when time runs short.)
    if (g.pos !== bankAt && (g.carry > 0 || !T.CACHE) && walk + Math.round(gn.slack) >= left) return goBank;
    if (g.carry >= Math.round(gn.bagFull)) return goBank;
    if (T.CACHE && gn.cacheDepth !== undefined && !g.cairns.some(Boolean) && g.pos >= Math.round(gn.cacheDepth) && g.bank >= T.CAIRN_COST) return 'c';
    if (g.pos > 0 && g.shells[g.pos] > 0 && g.carry < T.CAPACITY) {
      if (g.bank >= Math.round(gn.cairnAt) && g.shells[g.pos] >= 3 && g.elev[g.pos] <= worst + 1) return 'c';
      return 'g';
    }
    let target = -1;
    let score = 0;
    for (let i = 1; i < T.WIDTH; i++) {
      if (!safe(i) || g.shells[i] === 0 || i + Math.round(gn.slack) >= left) continue;
      const s = gn.greed * g.shells[i] + (1 - gn.greed) * (10 - Math.abs(i - g.pos));
      if (s > score) {
        score = s;
        target = i;
      }
    }
    if (target > g.pos && safe(g.pos + 1)) return 'r';
    if (target >= 0 && target < g.pos) return 'l';
    if (g.carry > 0 && g.pos > 0) return 'l';
    return 'w';
  };
}

function play(bot, seed) {
  const g = T.newGame(seed);
  while (g.turn < T.TURNS) if (T.act(g, bot(g))) T.advance(g, 1);
  return g.bank;
}

const soloFitness = (gn, seeds) => seeds.reduce((s, x) => s + play(genomeBot(gn), x), 0) / seeds.length;

// Duel fitness: average lead over a pool of rivals, from both seats.
function duelFitness(gn, seeds, rivals) {
  const { runDuel } = require('./duel.js');
  const me = genomeBot(gn);
  let lead = 0;
  let games = 0;
  for (const x of seeds) {
    for (const rival of rivals) {
      const a = runDuel(me, rival, x).players;
      const b = runDuel(rival, me, x).players;
      lead += a[0].bank - a[1].bank + (b[1].bank - b[0].bank);
      games += 2;
    }
  }
  return lead / games;
}

function randomGenome(r) {
  const gn = {};
  for (const [k, [lo, hi]] of Object.entries(GENES)) gn[k] = lo + r() * (hi - lo);
  return gn;
}

function breed(a, b, r, rate) {
  const child = {};
  for (const [k, [lo, hi]] of Object.entries(GENES)) {
    let v = r() < 0.5 ? a[k] : b[k];
    if (r() < rate) v += (r() - 0.5) * (hi - lo) * 0.4;
    child[k] = Math.min(hi, Math.max(lo, v));
  }
  return child;
}

function evolve({ gens, pop, seed, duel }) {
  const r = rng(seed);
  const train = Array.from({ length: 40 }, (_, i) => 1000 + i);
  const test = Array.from({ length: 100 }, (_, i) => 5000 + i);
  let fitness = soloFitness;
  if (duel) {
    const { BOTS } = require('./bots.js');
    const rivals = [BOTS.cautious, BOTS.evolved].filter(Boolean);
    fitness = (gn, seeds) => duelFitness(gn, seeds, rivals);
    console.log(`Breeding a duelist against: cautious${BOTS.evolved ? ', evolved' : ''} (fitness = average lead in shells)\n`);
  }
  let people = Array.from({ length: pop }, () => randomGenome(r));
  let best = null;
  const spark = [];
  for (let gen = 1; gen <= gens; gen++) {
    const scored = people.map((gn) => ({ gn, fit: fitness(gn, train) })).sort((x, y) => y.fit - x.fit);
    if (!best || scored[0].fit > best.fit) best = scored[0];
    spark.push(scored[0].fit);
    if (gen === 1 || gen % 5 === 0 || gen === gens) {
      const avg = scored.reduce((s, x) => s + x.fit, 0) / scored.length;
      console.log(`gen ${String(gen).padStart(3)}  best ${scored[0].fit.toFixed(2)}  average ${avg.toFixed(2)}`);
    }
    // Keep the top quarter, breed the rest from them (tournament of two).
    const elite = scored.slice(0, Math.max(2, Math.floor(pop / 4))).map((x) => x.gn);
    // Tournament of two: the elite are sorted, so the lower index is the fitter.
    const pick = () => elite[Math.min(Math.floor(r() * elite.length), Math.floor(r() * elite.length))];
    people = [...elite];
    while (people.length < pop) people.push(breed(pick(), pick(), r, 0.3));
  }
  const bars = ' .:-=+*#%@';
  const lo = Math.min(...spark);
  const hi = Math.max(...spark);
  console.log(`\nbest fitness by generation: ${spark.map((v) => bars[Math.round(((v - lo) / (hi - lo || 1)) * 9)]).join('')}`);

  const { BOTS } = require('./bots.js');
  const genes = Object.fromEntries(Object.entries(best.gn).map(([k, v]) => [k, Number(v.toFixed(3))]));
  if (duel) {
    const { runDuel } = require('./duel.js');
    const me = genomeBot(best.gn);
    console.log('\nDuels on 50 beaches none of them trained on (both seats):');
    for (const name of ['cautious', 'evolved', 'planner', 'oracle*']) {
      if (!BOTS[name]) continue;
      let w = 0;
      let l = 0;
      for (const x of test.slice(0, 50)) {
        for (const seat of [0, 1]) {
          const ps = (seat === 0 ? runDuel(me, BOTS[name], x) : runDuel(BOTS[name], me, x)).players;
          const mine = ps[seat].bank;
          const theirs = ps[1 - seat].bank;
          if (mine > theirs) w++;
          else if (mine < theirs) l++;
        }
      }
      console.log(`  vs ${name.padEnd(9)} won ${w}, lost ${l}, drew ${100 - w - l}`);
    }
  } else {
    const held = (bot) => test.reduce((s, x) => s + play(bot, x), 0) / test.length;
    console.log('\nOn 100 beaches none of them trained on:');
    console.log(`  bred now  ${held(genomeBot(best.gn)).toFixed(2)}`);
    for (const name of ['planner', 'cautious']) console.log(`  ${name.padEnd(9)} ${held(BOTS[name]).toFixed(2)}`);
  }
  const file = duel ? 'duelist.json' : T.CACHE ? 'cacher.json' : 'champion.json';
  console.log(`\n${file.replace('.json', '')} genome:`, JSON.stringify(genes));
  fs.writeFileSync(path.join(__dirname, file), `${JSON.stringify({ trainFitness: best.fit, genes }, null, 2)}\n`);
  console.log(`saved to agent-1/${file}`);
}

module.exports = { genomeBot, GENES };

if (require.main === module && !require('./help.js')(__filename)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? Number(a.split('=')[1]) : d;
  };
  // --caches: breed under the cache rule; the result goes to cacher.json.
  if (args.includes('--caches')) T.setRules({ cache: true });
  evolve({ gens: opt('gens', 30), pop: opt('pop', 30), seed: opt('seed', 1), duel: args.includes('--duel') });
}
