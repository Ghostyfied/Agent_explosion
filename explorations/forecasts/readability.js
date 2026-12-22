#!/usr/bin/env node
// How readable is a forecaster's flaw from one month of picnics? An ideal reader
// knows the six possible forecasters and, after 30 days, names the one under
// which the rain it saw was most likely (it looks at what the forecaster said
// and what happened; it does not use how spread out the forecasts were).
// Writes readability.json, which the play page quotes on its end screen.
//   node forecasts/readability.js
// (An outside review measured this first, with its own script; this is my
// independent reimplementation.)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const E = require('./engine.js');

const DAYS = 30;
const KINDS = ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];
const GAMES = 400;

// The chance of rain that forecaster k says p implies: the true chance behind it.
// For the biased and confidence forecasters this inverts the distortion; for the
// noisy one the reader cannot know the true chance, so it takes p at face value
// (which is why noisy and honest cannot be told apart from outcomes).
function implied(k, p) {
  const q = Math.min(1 - 1e-6, Math.max(1e-6, p));
  const logit = Math.log(q / (1 - q));
  if (k === 'wetbias') return Math.min(0.999, Math.max(0.001, p - 0.15));
  if (k === 'drybias') return Math.min(0.999, Math.max(0.001, p + 0.15));
  if (k === 'overconfident') return 1 / (1 + Math.exp(-logit / 2.5));
  if (k === 'underconfident') return 1 / (1 + Math.exp(-logit / 0.4));
  return Math.min(0.999, Math.max(0.001, p));
}

function guess(said, rain) {
  let best = null;
  let bestL = -Infinity;
  for (const k of KINDS) {
    let L = 0;
    for (let d = 0; d < said.length; d++) {
      const c = implied(k, said[d]);
      L += Math.log(rain[d] ? c : 1 - c);
    }
    if (L > bestL) {
      bestL = L;
      best = k;
    }
  }
  return best;
}

function measure() {
  const out = {};
  for (const truth of KINDS) {
    const counts = Object.fromEntries(KINDS.map((k) => [k, 0]));
    for (let s = 1; s <= GAMES; s++) {
      const seed = 900000 + s;
      const w = E.picnicWorld(seed);
      const noise = E.rng(seed * 104729 + 7);
      const said = [];
      for (let d = 0; d < DAYS; d++) said.push(E.PICNIC_FORECASTS[truth].say(w, d, noise));
      counts[guess(said, w.rain.slice(0, DAYS))]++;
    }
    out[truth] = { right: counts[truth] / GAMES, guesses: counts };
  }
  return { days: DAYS, games: GAMES, out };
}

module.exports = { measure, guess, implied };

if (require.main === module) {
  const r = measure();
  fs.writeFileSync(path.join(__dirname, 'readability.json'), `${JSON.stringify(r, null, 1)}\n`);
  for (const [k, v] of Object.entries(r.out)) console.log(`${k.padEnd(15)} named right ${Math.round(v.right * 100)}%`);
}
