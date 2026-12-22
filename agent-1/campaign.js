#!/usr/bin/env node
// Tide Ledger: The Long Week — a campaign of seven beaches.
//
// Each day is one season on a new beach. At dusk the landlord takes the rent,
// which rises every day; what is left stays in your ledger. Between days you
// may spend savings on gear. Each piece of gear is one of the rules the rules
// lab (lab.js) measured, so the lab's table is your shopping guide.
// You start with 3 shells put by. Cannot pay the rent and the week is over.
//
//   node agent-1/campaign.js                  # play the week (random)
//   node agent-1/campaign.js --seed=5         # a fixed week
//   node agent-1/campaign.js --demo           # the planner plays a week, shopping greedily
//   node agent-1/campaign.js --shops          # which shopping plan survives best? (bots)
//   add --hard for steeper rent

'use strict';

const T = require('./tide-ledger.js');
const { BOTS, runGame } = require('./bots.js');

const DAYS = 7;
const START = 3; // you start the week with a little put by, so one bad day is not the end
// Rent at dusk: 2 on day 1 up to 8 on day 7; --hard makes it 3 up to 9.
let HARD = false;
const rent = (day) => (HARD ? 2 : 1) + day;

const GEAR = {
  bag: { name: 'a bigger bag', cost: 5, what: 'carry 9, heavy at 6', rules: (r) => ({ capacity: r.capacity + 3, heavy: r.heavy + 2 }) },
  spyglass: { name: 'a spyglass', cost: 4, what: 'the forecast reaches 5 turns ahead', rules: (r) => ({ reach: r.reach + 2 }) },
  almanac: { name: 'a tide almanac', cost: 7, what: 'the forecast becomes exact', rules: () => ({ fuzz: 0 }) },
  trowel: { name: "a mason's trowel", cost: 5, what: 'your cairns become caches: bank at them', rules: () => ({ cache: true }) },
};

function newWeek(seed) {
  return { seed, day: 0, savings: START, gear: [], days: [], over: false };
}

function rulesFor(week) {
  let r = { ...T.rules() };
  for (const k of week.gear) r = { ...r, ...GEAR[k].rules(r) };
  return r;
}

// Play one day with `bot` (or with `human`, an async function), then pay rent.
async function playDay(week, chooser, out) {
  week.day++;
  const base = T.rules();
  T.setRules(rulesFor(week));
  let g;
  try {
    g = T.newGame(week.seed * 100 + week.day);
    while (g.turn < T.TURNS) {
      const cmd = await chooser(g);
      if (cmd === 'q') {
        week.over = true;
        week.quit = true;
        break;
      }
      const before = g.log.length;
      const err = T.act(g, cmd);
      if (out) {
        if (err) out(`  ${err}`);
        for (const l of g.log.slice(before)) out(`  * ${l}`);
      } else if (err) T.advance(g, 1);
    }
  } finally {
    T.setRules(base);
  }
  const due = rent(week.day);
  const total = week.savings + g.bank;
  week.days.push({ day: week.day, banked: g.bank, rent: due, swept: g.wipeouts });
  if (week.quit) return;
  if (total < due) {
    week.over = true;
    week.savings = total;
    week.broke = true;
    return;
  }
  week.savings = total - due;
  if (week.day >= DAYS) week.over = true;
}

// Shopping plans for the bots: buy in this order whenever the next item is
// affordable while keeping half of tomorrow's rent in hand.
const PLANS = {
  thrifty: [],
  'bag only': ['bag'],
  'trowel only': ['trowel'],
  'spyglass only': ['spyglass'],
  'almanac only': ['almanac'],
  'bag, trowel': ['bag', 'trowel'],
  'everything': ['bag', 'trowel', 'spyglass', 'almanac'],
};

function shopByPlan(week, plan) {
  const bought = [];
  for (const k of plan) {
    if (week.gear.includes(k)) continue;
    const reserve = Math.ceil(rent(week.day + 1) / 2);
    if (week.savings - GEAR[k].cost >= reserve) {
      week.savings -= GEAR[k].cost;
      week.gear.push(k);
      bought.push(k);
    } else break; // keep to the order: save up for the next item
  }
  return bought;
}

async function botWeek(seed, bot, plan, out) {
  const week = newWeek(seed);
  while (!week.over) {
    await playDay(week, bot, null);
    const d = week.days[week.days.length - 1];
    let bought = [];
    if (!week.over) bought = shopByPlan(week, plan);
    if (out) {
      out(
        `Day ${d.day}: banked ${String(d.banked).padStart(2)}, rent ${d.rent}, ` +
          `${week.broke ? 'could not pay. The week is over.' : `savings ${week.savings}`}` +
          `${bought.length ? `  — bought ${bought.map((k) => GEAR[k].name).join(', ')}` : ''}`,
      );
    }
  }
  return week;
}

function summary(week) {
  if (week.quit) return `You left on day ${week.day} with ${week.savings} in the ledger.`;
  if (week.broke) return `Broke on day ${week.day}: ${week.savings} shells against a rent of ${rent(week.day)}.`;
  return `You made it through all ${DAYS} days with ${week.savings} shells saved.`;
}

async function demo(seed) {
  console.log(`The Long Week — the planner shops "bag, trowel", week ${seed}\n`);
  const week = await botWeek(seed, BOTS.planner, PLANS['bag, trowel'], console.log);
  console.log(`\n${summary(week)}  Gear: ${week.gear.map((k) => GEAR[k].name).join(', ') || 'none'}.`);
}

async function shops(n) {
  console.log(`Which shopping plan gets the planner through the week? ${n} weeks each\n`);
  console.log('plan            survived  avg days  avg savings (survivors)');
  for (const [name, plan] of Object.entries(PLANS)) {
    let survived = 0;
    let days = 0;
    let saved = 0;
    for (let s = 1; s <= n; s++) {
      const w = await botWeek(s, BOTS.planner, plan, null);
      days += w.day;
      if (!w.broke) {
        survived++;
        saved += w.savings;
      }
    }
    console.log(
      `${name.padEnd(15)} ${`${survived}/${n}`.padStart(8)} ${(days / n).toFixed(1).padStart(9)} ${(survived ? saved / survived : 0).toFixed(1).padStart(12)}`,
    );
  }
}

async function interactive(seed) {
  const readline = require('node:readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const lines = [];
  let waiting = null;
  let closed = false;
  rl.on('line', (l) => (waiting ? (waiting(l), (waiting = null)) : lines.push(l)));
  rl.on('close', () => {
    closed = true;
    if (waiting) waiting('q');
  });
  const ask = (q) => {
    process.stdout.write(q);
    if (lines.length) return Promise.resolve(lines.shift());
    if (closed) return Promise.resolve('q');
    return new Promise((res) => (waiting = res));
  };

  const week = newWeek(seed);
  console.log(`The Long Week (week ${seed}). Seven beaches; rent at dusk rises from ${rent(1)} to ${rent(DAYS)}.`);
  console.log('Each day: l/r move, g gather, c cairn, w wait, ? hint, q leave the week.\n');
  while (!week.over) {
    const kit = week.gear.map((k) => GEAR[k].name).join(', ');
    console.log(`=== Day ${week.day + 1} of ${DAYS} — tonight's rent ${rent(week.day + 1)}, ledger ${week.savings}${kit ? `, gear: ${kit}` : ''} ===`);
    await playDay(
      week,
      async (g) => {
        for (;;) {
          console.log(T.render(g));
          const soon = g.pos > 0 ? T.dangerIn(g, g.pos) : 0;
          if (soon) console.log(` ! the tide may cover your tile in ${soon} turn${soon > 1 ? 's' : ''}`);
          const a = (await ask('> ')).trim().toLowerCase()[0] || 'w';
          if (a !== '?') return a;
          const ranked = BOTS.planner.rank(g);
          console.log(`  The planner would press ${ranked.length ? ranked[0].action : 'w'}.\n`);
        }
      },
      console.log,
    );
    const d = week.days[week.days.length - 1];
    if (week.quit) break;
    console.log(`\nDusk. You banked ${d.banked}; the landlord takes ${d.rent}.`);
    if (week.broke) break;
    console.log(`Ledger: ${week.savings} shells.`);
    if (week.over) break;
    // The shop.
    for (;;) {
      const offers = Object.entries(GEAR).filter(([k]) => !week.gear.includes(k));
      if (offers.length === 0) break;
      console.log(`\nThe shop (tomorrow's rent: ${rent(week.day + 1)}). Your ledger: ${week.savings}`);
      offers.forEach(([k, gr], i) => console.log(`  ${i + 1}. ${gr.name} — ${gr.cost} shells: ${gr.what}`));
      const a = (await ask('Buy which number (enter to sail on)? ')).trim();
      if (a === 'q') {
        week.quit = true;
        break;
      }
      const pick = offers[Number(a) - 1];
      if (!pick) break;
      if (pick[1].cost > week.savings) {
        console.log('  You cannot afford that.');
        continue;
      }
      week.savings -= pick[1].cost;
      week.gear.push(pick[0]);
      console.log(`  Bought ${pick[1].name}.`);
    }
    if (week.quit) break;
    console.log();
  }
  console.log(`\n${summary(week)}`);
  rl.close();
}

module.exports = { GEAR, PLANS, botWeek, rent };

if (require.main === module && !require('./help.js')(__filename)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? Number(a.split('=')[1]) : d;
  };
  HARD = args.includes('--hard');
  if (args.includes('--demo')) demo(opt('seed', 1));
  else if (args.includes('--shops')) shops(Math.max(1, opt('weeks', 20) || 1));
  else interactive(opt('seed', Date.now() % 100000));
}
