#!/usr/bin/env node
// The rules lab: change one rule at a time and see what it does to the game.
//
// For each variant it plays the same beaches with four bots and reports:
//   skill  = planner minus homebody: how much good play is rewarded
//   sight  = oracle minus planner: how much knowing the true tides is worth,
//            i.e. how much of the game is about reading the forecast
//   risk   = how often the planner is swept away per season
//   cairns = how many cairns the planner builds per season
//
//   node agent-1/lab.js                # 30 beaches per variant
//   node agent-1/lab.js --seeds=60

'use strict';

const T = require('./tide-ledger.js');
const { BOTS, runGame } = require('./bots.js');

const VARIANTS = [
  ['the game as it ships', {}],
  ['clear skies (exact forecast)', { fuzz: 0 }],
  ['fog (forecast ±2)', { fuzz: 2 }],
  ['short sight (1 turn ahead)', { reach: 1 }],
  ['long sight (6 turns ahead)', { reach: 6 }],
  ['big bag (10, heavy at 6)', { capacity: 10, heavy: 6 }],
  ['weak back (heavy at 2)', { heavy: 2 }],
  ['long season (45 turns)', { turns: 45 }],
  ['cheap cairns (1 shell)', { cairnCost: 1 }],
  ['tall cairns (+4)', { cairnRaise: 4 }],
  ['tall cheap cairns (+4, 1 shell)', { cairnRaise: 4, cairnCost: 1 }],
  ['cairns are caches (bank there)', { cache: true }],
  ['caches, 4 shells each', { cache: true, cairnCost: 4 }],
];

const PLAYERS = ['homebody', 'cautious', 'planner', 'oracle*'];

function measure(rules, seeds) {
  const base = T.rules();
  T.setRules(rules);
  try {
    const out = {};
    for (const name of PLAYERS) {
      let bank = 0;
      let swept = 0;
      let cairns = 0;
      const bot = (g) => {
        const cmd = BOTS[name](g);
        if (cmd === 'c' && g.pos > 0 && g.bank >= T.CAIRN_COST) cairns++;
        return cmd;
      };
      for (let s = 1; s <= seeds; s++) {
        const r = runGame(bot, s);
        bank += r.bank;
        swept += r.swept;
      }
      out[name] = { mean: bank / seeds, swept: swept / seeds, cairns: cairns / seeds };
    }
    return out;
  } finally {
    T.setRules(base);
  }
}

function bar(v, scale) {
  const n = Math.max(0, Math.round(v * scale));
  return '#'.repeat(Math.min(n, 20));
}

function main() {
  const arg = process.argv.slice(2).find((a) => a.startsWith('--seeds='));
  const seeds = Math.max(1, (arg ? Number(arg.split('=')[1]) : 30) || 1);
  console.log(`Tide Ledger rules lab — ${seeds} beaches per variant, mean shells banked\n`);
  console.log(
    `${'variant'.padEnd(32)} ${'home'.padStart(5)} ${'caut'.padStart(5)} ${'plan'.padStart(5)} ${'orac'.padStart(5)}   skill  sight  risk  cairns`,
  );
  const results = [];
  for (const [label, rules] of VARIANTS) {
    const m = measure(rules, seeds);
    const skill = m.planner.mean - m.homebody.mean;
    const sight = m['oracle*'].mean - m.planner.mean;
    results.push({ label, skill, sight });
    console.log(
      `${label.padEnd(32)} ${PLAYERS.map((p) => m[p].mean.toFixed(1).padStart(5)).join(' ')}   ${skill.toFixed(1).padStart(5)}  ${sight.toFixed(1).padStart(5)}  ${m.planner.swept.toFixed(2).padStart(4)}  ${m.planner.cairns.toFixed(2).padStart(6)}`,
    );
  }
  console.log('\nHow much of each variant is about reading the forecast (sight):');
  for (const r of results) console.log(`  ${r.label.padEnd(32)} ${bar(r.sight, 4)} ${r.sight.toFixed(1)}`);
}

if (!require('./help.js')(__filename)) main();
