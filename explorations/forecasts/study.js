#!/usr/bin/env node
// The study: every forecast condition, every player, the same worlds (seeds).
// Writes results.json and prints the tables. Deterministic: run it again and
// the numbers come out the same.
//
//   node forecasts/study.js            # 1000 picnic seasons and 300 tide seasons per cell
//   node forecasts/study.js --quick    # fewer, for a fast look

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const E = require('./engine.js');

const quick = process.argv.includes('--quick');
const N_PICNIC = quick ? 200 : 1000;
const N_TIDE = quick ? 60 : 300;

// Mean with a 95% confidence interval (normal approximation; fine for these sample sizes).
function stats(xs) {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  return { mean, ci: (1.96 * sd) / Math.sqrt(n), n };
}

// The difference between two conditions on the same seeds (paired), with its CI.
const paired = (a, b) => stats(a.map((x, i) => x - b[i]));

function picnic() {
  const scores = {};
  for (const f of Object.keys(E.PICNIC_FORECASTS)) {
    for (const [p, fn] of Object.entries(E.PICNIC_PLAYERS)) {
      scores[`${f}|${p}`] = Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(i + 1, f, fn));
    }
  }
  const none = stats(scores['none|trusting']).mean;
  const perfect = stats(scores['perfect|trusting']).mean;
  const honest = stats(scores['honest|trusting']).mean;
  const cells = {};
  for (const [k, xs] of Object.entries(scores)) {
    const s = stats(xs);
    const [f, p] = k.split('|');
    cells[k] = {
      forecast: f,
      player: p,
      ...s,
      // share of what an honest probability is worth (over no forecast) that this cell keeps
      ofHonest: (s.mean - none) / (honest - none),
      vsHonestTrusting: paired(xs, scores['honest|trusting']),
    };
  }
  // The comparisons the findings page states, each paired on the same seasons.
  const d = (a, b) => paired(scores[a], scores[b]);
  const claims = {
    honestOverNone: d('honest|trusting', 'none|trusting'),
    perfectOverHonest: d('perfect|trusting', 'honest|trusting'),
    noise15: d('fuzzy|trusting', 'honest|trusting'),
    noise30: d('noisy|trusting', 'honest|trusting'),
    wetBias: d('wetbias|trusting', 'honest|trusting'),
    dryBias: d('drybias|trusting', 'honest|trusting'),
    overconfident: d('overconfident|trusting', 'honest|trusting'),
    timid: d('underconfident|trusting', 'honest|trusting'),
    learnWet: d('wetbias|learning', 'wetbias|trusting'),
    learnDry: d('drybias|learning', 'drybias|trusting'),
    learnTimid: d('underconfident|learning', 'underconfident|trusting'),
    learnHonest: d('honest|learning', 'honest|trusting'),
    learnNoise15: d('fuzzy|learning', 'fuzzy|trusting'),
    cautiousHonest: d('honest|cautious', 'honest|trusting'),
    cautiousDry: d('drybias|cautious', 'honest|trusting'),
    cautiousWet: d('wetbias|cautious', 'none|trusting'),
  };
  return { n: N_PICNIC, none, perfect, honest, cells, claims };
}

// A ceiling for learning: a player who knows the forecaster's true calibration
// curve (how often it really rains when it says each chance), measured on 3000
// other seasons (seeds the study never plays), and decides on that.
function idealLearner(forecast) {
  const bins = Array.from({ length: 20 }, () => [0, 0]);
  for (let s = 5001; s <= 8000; s++) {
    const w = E.picnicWorld(s);
    const r = E.rng(s * 104729 + 7);
    for (let d = 0; d < E.PICNIC.DAYS; d++) {
      const p = E.PICNIC_FORECASTS[forecast].say(w, d, r);
      const b = bins[Math.min(19, Math.floor(p * 20))];
      b[0]++;
      if (w.rain[d]) b[1]++;
    }
  }
  return (p, past, base) => {
    if (p === null) return base < E.PICNIC.THRESHOLD ? 'out' : 'in';
    const b = bins[Math.min(19, Math.floor(p * 20))];
    return (b[0] ? b[1] / b[0] : p) < E.PICNIC.THRESHOLD ? 'out' : 'in';
  };
}

function ceilings() {
  const out = {};
  for (const f of ['honest', 'fuzzy', 'noisy', 'wetbias', 'drybias', 'overconfident', 'underconfident']) {
    const knows = idealLearner(f); // measured once, on the separate seasons
    const ideal = Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(i + 1, f, knows));
    const trusting = Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(i + 1, f, E.PICNIC_PLAYERS.trusting));
    const learning = Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(i + 1, f, E.PICNIC_PLAYERS.learning));
    out[f] = { idealOverTrusting: paired(ideal, trusting), learningOverTrusting: paired(learning, trusting) };
  }
  return out;
}

// How the learning player does with a longer or shorter record (season length),
// per sixty days, against the trusting player on the same seasons.
function recordLength() {
  const out = [];
  for (const days of [30, 60, 120, 240]) {
    const row = { days, forecasts: {} };
    for (const f of ['honest', 'fuzzy', 'wetbias', 'underconfident']) {
      const per = (p) => Array.from({ length: N_PICNIC }, (_, i) => (E.playPicnic(i + 1, f, E.PICNIC_PLAYERS[p], E.PICNIC.INDOORS, days) * 60) / days);
      row.forecasts[f] = paired(per('learning'), per('trusting'));
    }
    out.push(row);
  }
  return out;
}

// Replication: the headline comparisons again, on seasons the study never used
// (seeds from 20001), to see whether they hold on fresh weather.
function replication() {
  const P0 = 20000;
  const pic = (f, p) => Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(P0 + i + 1, f, E.PICNIC_PLAYERS[p]));
  const tid = (c, p) => Array.from({ length: N_TIDE }, (_, i) => E.playTide(P0 + i + 1, c, E.TIDE_PLAYERS[p]));
  const honest = pic('honest', 'trusting');
  const shipped = tid('fuzzy1', 'trusting');
  const shippedC = tid('fuzzy1', 'cautious');
  return {
    honestOverNone: paired(honest, pic('none', 'trusting')),
    noise15: paired(pic('fuzzy', 'trusting'), honest),
    wetBias: paired(pic('wetbias', 'trusting'), honest),
    timid: paired(pic('underconfident', 'trusting'), honest),
    learnWet: paired(pic('wetbias', 'learning'), pic('wetbias', 'trusting')),
    learnHonest: paired(pic('honest', 'learning'), honest),
    reachShort: paired(tid('short', 'cautious'), shippedC),
    lowBias: paired(tid('lowbias', 'trusting'), shipped),
    highBias: paired(tid('highbias', 'trusting'), shipped),
  };
}

// The same picnic with other stakes: what indoors is worth moves the threshold
// (0 -> go out when p < 1/2; 1 -> p < 1/3, the main study; 2 -> p < 1/6).
function stakes() {
  const out = [];
  for (const indoors of [0, 1, 2]) {
    const th = (E.PICNIC.DRY - indoors) / (E.PICNIC.DRY - E.PICNIC.WET);
    const run = (f, p) => Array.from({ length: N_PICNIC }, (_, i) => E.playPicnic(i + 1, f, E.PICNIC_PLAYERS[p], indoors));
    const none = run('none', 'trusting');
    const honest = run('honest', 'trusting');
    const row = { indoors, threshold: th, none: stats(none), honest: stats(honest), perfect: stats(run('perfect', 'trusting')), forecasts: {} };
    for (const f of ['fuzzy', 'noisy', 'wetbias', 'drybias', 'overconfident', 'underconfident']) {
      for (const p of ['trusting', 'learning']) {
        const xs = run(f, p);
        const st = stats(xs);
        row.forecasts[`${f}|${p}`] = { ...st, ofHonest: (st.mean - row.none.mean) / (row.honest.mean - row.none.mean), vsNone: paired(xs, none) };
      }
    }
    out.push(row);
  }
  return out;
}

function tide() {
  const scores = {};
  for (const c of Object.keys(E.TIDE_FORECASTS)) {
    for (const [p, fn] of Object.entries(E.TIDE_PLAYERS)) {
      scores[`${c}|${p}`] = Array.from({ length: N_TIDE }, (_, i) => E.playTide(i + 1, c, fn));
    }
  }
  scores['truth|oracle'] = Array.from({ length: N_TIDE }, (_, i) => E.playTide(i + 1, 'none', E.tideOracle));
  const oracle = stats(scores['truth|oracle']).mean;
  const cells = {};
  for (const [k, xs] of Object.entries(scores)) {
    const [c, p] = k.split('|');
    const s = stats(xs);
    const none = p === 'oracle' ? 0 : stats(scores[`none|${p}`]).mean;
    const base = p === 'oracle' ? null : scores[`fuzzy1|${p}`];
    cells[k] = {
      forecast: c,
      player: p,
      ...s,
      // how much of the gap between knowing nothing and knowing everything this forecast closes
      gapClosed: p === 'oracle' ? 1 : (s.mean - none) / (oracle - none),
      vsShipped: base ? paired(xs, base) : null,
    };
  }
  const d = (a, b) => paired(scores[a], scores[b]);
  const claims = {
    exactOverNone: d('exact|trusting', 'none|trusting'),
    oracleOverExact: d('truth|oracle', 'exact|trusting'),
    reachShort: d('short|cautious', 'fuzzy1|cautious'),
    reachLong: d('long|cautious', 'fuzzy1|cautious'),
    precisionExact: d('exact|cautious', 'fuzzy1|cautious'),
    precision2: d('fuzzy2|cautious', 'fuzzy1|cautious'),
    highBias: d('highbias|trusting', 'fuzzy1|trusting'),
    lowBias: d('lowbias|trusting', 'fuzzy1|trusting'),
    lowVsHigh: d('lowbias|trusting', 'highbias|trusting'),
    cautionAt1: d('fuzzy1|cautious', 'fuzzy1|trusting'),
    cautionAt2: d('fuzzy2|cautious', 'fuzzy2|trusting'),
    learnHigh: d('highbias|learning', 'highbias|cautious'),
    learnLow: d('lowbias|learning', 'lowbias|cautious'),
    learnShipped: d('fuzzy1|learning', 'fuzzy1|cautious'),
    overconfidentVsTold: d('overconfident|cautious', 'fuzzy2|cautious'),
    fadingVsShipped: d('longfading|cautious', 'fuzzy1|cautious'),
    fadingVsLong: d('longfading|cautious', 'long|cautious'),
  };
  // How often the sea took the bag (trusting player), to check the story told about the biases.
  const swept = {};
  for (const c of ['fuzzy1', 'highbias', 'lowbias']) swept[c] = stats(Array.from({ length: N_TIDE }, (_, i) => E.playTide(i + 1, c, E.TIDE_PLAYERS.trusting, true).swept));
  return { n: N_TIDE, oracle, cells, claims, swept };
}

function table(title, rows) {
  console.log(`\n${title}`);
  for (const r of rows) console.log(r);
}

const t0 = Date.now();
const P = picnic();
const T = tide();
const S = stakes();
const C = ceilings();
const L = recordLength();
const R = replication();
const results = {
  replication: R,
  stakes: S,
  ceilings: C,
  recordLength: L,
  made: 'node forecasts/study.js',
  seeds: { picnic: P.n, tide: T.n },
  picnic: P,
  tide: T,
  seconds: Math.round((Date.now() - t0) / 100) / 10,
};
if (!quick) fs.writeFileSync(path.join(__dirname, 'results.json'), `${JSON.stringify(results, null, 1)}\n`);

const f1 = (x) => x.toFixed(1);
const pct = (x) => `${Math.round(x * 100)}%`;
table(
  `PICNIC: mean score over ${P.n} seasons of ${E.PICNIC.DAYS} days (±95% CI). No forecast ${f1(P.none)}, perfect ${f1(P.perfect)}, honest probability ${f1(P.honest)}.`,
  Object.keys(E.PICNIC_FORECASTS).map(
    (f) =>
      `${E.PICNIC_FORECASTS[f].label.padEnd(36)} ${Object.keys(E.PICNIC_PLAYERS)
        .map((p) => {
          const c = P.cells[`${f}|${p}`];
          return `${p} ${f1(c.mean).padStart(6)} ±${c.ci.toFixed(1)} (${pct(c.ofHonest)})`;
        })
        .join('   ')}`,
  ),
);
table(
  `TIDE: shells banked over ${T.n} seasons (±95% CI); the oracle (sees every true tide) banks ${f1(T.oracle)}. In brackets: the share of the gap between no forecast and the oracle that is closed.`,
  Object.keys(E.TIDE_FORECASTS).map(
    (c) =>
      `${E.TIDE_FORECASTS[c].label.padEnd(46)} ${Object.keys(E.TIDE_PLAYERS)
        .map((p) => {
          const x = T.cells[`${c}|${p}`];
          return `${p} ${x.mean.toFixed(2).padStart(5)} ±${x.ci.toFixed(2)} (${pct(x.gapClosed)})`;
        })
        .join('   ')}`,
  ),
);
table(
  'PICNIC WITH OTHER STAKES (trusting / learning player): share of the honest forecast\'s worth kept, and the change against no forecast at all',
  S.map(
    (r) =>
      `go out when p < ${r.threshold.toFixed(2)}: none ${r.none.mean.toFixed(1)}, honest ${r.honest.mean.toFixed(1)}, perfect ${r.perfect.mean.toFixed(1)} | ${['fuzzy', 'noisy', 'wetbias', 'overconfident', 'underconfident']
        .map((f) => `${f} ${pct(r.forecasts[`${f}|trusting`].ofHonest)}/${pct(r.forecasts[`${f}|learning`].ofHonest)}`)
        .join(' ')}`,
  ),
);
table(
  'LEARNING: the learning player and an ideal one (knows the true calibration) against trusting, points per season',
  Object.entries(C).map(([f, c]) => `${f.padEnd(16)} learning ${c.learningOverTrusting.mean.toFixed(2)} ±${c.learningOverTrusting.ci.toFixed(2)}   ideal ${c.idealOverTrusting.mean.toFixed(2)} ±${c.idealOverTrusting.ci.toFixed(2)}`),
);
table(
  'RECORD LENGTH: learning minus trusting, points per 60 days',
  L.map((r) => `${String(r.days).padStart(4)} days: ${Object.entries(r.forecasts).map(([f, c]) => `${f} ${c.mean.toFixed(2)} ±${c.ci.toFixed(2)}`).join('   ')}`),
);
console.log(`\n${results.seconds} s${quick ? ' (quick: results.json not written)' : '; wrote forecasts/results.json'}`);
