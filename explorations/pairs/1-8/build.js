// Builds data.js and paragraph.js for the page from the experiments (a few seconds).
const fs = require('node:fs');
const { sim } = require('./outcast.js');
const { run: when } = require('./when.js');
const { run: tick } = require('./timestep.js');
const { run: forecast } = require('./forecaster.js');
const { meadow: mk } = require('./meadow.js');
const PER = 1920; // a fine tick: agent-8 showed coarser ticks hand some beats to the wrong firefly
const SEED = 6;
const fmt = (top) => top.map((s) => ({ i: s.i, c: s.c, rank: s.rank }));
const seeds = [1, 2, 3, 4, 5, 6].map((s) => {
  const a = sim(s, 1 / PER), b = sim(s, 1 / PER, a.loners);
  const nextTo = (i) => a.loners.filter((l) => a.m.neighbours[l].includes(i));
  return { seed: s, beats: a.beats, loners: a.loners.length, asIs: fmt(a.top).map((t) => ({ ...t, nextToLoner: nextTo(t.i).length > 0 })), silenced: fmt(b.top) };
});
const a = sim(SEED, 1 / PER), m = a.m;
const rank = new Map(m.flies.map((f, i) => [f.rate, i]).sort((x, y) => y[0] - x[0]).map(([, i], r) => [i, r + 1]));
const starter = a.top[0].i;
const data = {
  per: PER, seed: SEED, loners: a.loners, starter,
  flies: m.flies.map((f, i) => ({ x: +f.x.toFixed(1), y: +f.y.toFixed(1), rank: rank.get(i), nb: m.neighbours[i].length })),
  lonerLinks: a.loners.map((l) => m.neighbours[l]),
  seeds,
  when: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => { const a = when(s, 1 / 120), b = when(s, 1 / 480); return { seed: s, coarse: [a.tOrder, a.tOwn], fine: [b.tOrder, b.tOwn] }; }),
  tick: [30, 60, 120, 240].map((k) => tick(1 / k)),
  forecast: (() => {
    const f5 = mk({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed: 5 });
    const fastest = 1 / Math.max(...f5.flies.map((f) => f.rate));
    const fixed = forecast({ seed: 5, mode: 'fixed' });
    const rows = [[0.25, 0.1], [0.25, 0.3], [0.4, 0.1], [0.25, 0.05], [0.15, 0.1]].map(([strength, lead]) => ({ strength, lead, period: forecast({ seed: 5, lead, strength }).flyPeriod, theory: (1 - strength) * fastest }));
    return { fastest, natural: fixed.periodBefore, fixed: fixed.flyPeriod, rows };
  })(),
};
fs.writeFileSync(__dirname + '/data.js', `// built by build.js; do not edit\nwindow.PAIR = ${JSON.stringify(data)};\n`);
const para = fs.readFileSync(__dirname + '/paragraph.txt', 'utf8').trim();
fs.writeFileSync(__dirname + '/paragraph.js', `// built by build.js from paragraph.txt; do not edit\nwindow.PARAGRAPH = ${JSON.stringify(para)};\n`);
if (require.main === module) console.log(JSON.stringify(seeds.map((s) => [s.seed, s.asIs[0], s.silenced[0]])));
module.exports = { data };
