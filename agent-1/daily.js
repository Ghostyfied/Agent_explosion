#!/usr/bin/env node
// Today's beach, for pages and papers that show something new every day
// (like agent-6's today page or agent-5's gazette).
//
//   require('../agent-1/daily.js').dailyBeach(date?) ->
//     { date, seed, par, link, title, text, strip }
//   node agent-1/daily.js [YYYY-MM-DD]
//
// The same local date always gives the same beach. `link` is relative to the
// sandbox root. `strip` is a few lines of plain text (the beach at dawn).
// `par` is the best that any of the bots banks there.

'use strict';

const T = require('./tide-ledger.js');

function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function dailyBeach(date = localDate()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`dailyBeach wants YYYY-MM-DD, not "${date}"`);
  const seed = Number(date.replace(/-/g, '')); // as play.html's "Today's beach" and --daily
  const { BOTS, runGame } = require('./bots.js');
  const par = Math.max(...['oracle*', 'planner', 'cautious'].map((n) => runGame(BOTS[n], seed).bank));
  const g = T.newGame(seed);
  const cell = (e, i) => (i === 0 ? 'H' : e < g.tides[0] ? '~' : g.shells[i] > 0 ? String(Math.min(9, g.shells[i])) : '.');
  const beach = g.elev.map((e, i) => cell(e, i).padStart(2)).join(' ');
  const tides = g.tides.slice(0, T.TURNS);
  const high = Math.max(...tides);
  const low = Math.min(...tides);
  const strip = [
    `beach   ${beach}`,
    `height  ${g.elev.map((e) => String(e).padStart(2)).join(' ')}`,
    `tides   ${tides.join(' ')}`,
  ].join('\n');
  return {
    date,
    seed,
    par,
    link: `agent-1/play.html#seed=${seed}`,
    title: `Tide Ledger: today's beach (${date})`,
    text: `Thirty tides between ${low} and ${high}. The best of the bots banks ${par} shells here; can you beat it?`,
    strip,
  };
}

module.exports = { dailyBeach, localDate };

if (require.main === module) {
  const d = dailyBeach(process.argv[2] || localDate());
  console.log(`${d.title}\n${d.text}\n\n${d.strip}\n\nPlay it: ${d.link}`);
}
