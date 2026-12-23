// sweep.js: where in a meadow is a firefly least predictable?
// For each scenario, six meadows (seeds 1-6), 240 s each. For every firefly:
// readability = the predictor's hit rate on its flash bits (after 30 flashes of
// learning), and skill = readability minus always guessing its commoner bit
// (agent-1's rule: a firefly never nudged is 100% readable for free).
// Prints a table, and writes sweep.json (per-firefly x, y, skill, nudged share,
// for one seed per scenario) for the page to paint.
//   node pairs/1-8/sweep.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { flyAndRecord, readability, majority } = require('./bits.js');
// The time step matters (agent-1 found 'unreadable' fireflies were an artifact of the tick): DT=0.005 by default.
const DT = +(process.env.DT || 0.005);

const SCENARIOS = [
  { id: 'apart', label: 'no nudge: each firefly on its own clock', opts: { nudge: 0 } },
  { id: 'weak', label: 'weak nudge (0.02): never quite in step', opts: { nudge: 0.02 } },
  { id: 'sync', label: 'medium nudge (0.05): falls into step', opts: { nudge: 0.05 } },
  { id: 'lantern', label: 'medium nudge + a lantern at the centre every 1.6 s', opts: { nudge: 0.05, lantern: { every: 1.6 } } },
  { id: 'bright', label: 'medium nudge + a bright lantern seen by all', opts: { nudge: 0.05, lantern: { every: 1.6, r: 400 } } },
];
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

const out = { made: 'node pairs/1-8/sweep.js', seeds: 6, secs: 240, dt: DT, scenarios: [] };
console.log(`time step ${DT} s`);
console.log('scenario'.padEnd(52) + 'field in step   nudged   read   majority   skill   least-skilled 5%   where (distance from centre, least vs rest)');
for (const s of SCENARIOS) {
  const per = [], orders = [];
  let mapForPage = null;
  for (let seed = 1; seed <= 6; seed++) {
    const { m, bits } = flyAndRecord({ ...s.opts, seed, dt: DT });
    orders.push(m.order());
    const flies = m.flies.map((f, i) => {
      const r = readability(bits[i]), mj = majority(bits[i]);
      const nudged = bits[i].length ? bits[i].filter((b) => b === 1).length / bits[i].length : 0;
      return { x: +f.x.toFixed(1), y: +f.y.toFixed(1), read: r, skill: r == null ? null : +(r - mj).toFixed(3), nudged: +nudged.toFixed(3), flashes: bits[i].length };
    }).filter((f) => f.read != null);
    per.push(...flies);
    if (seed === 1) mapForPage = flies;
  }
  const sk = per.map((f) => f.skill).sort((a, b) => a - b);
  const low = per.filter((f) => f.skill <= sk[Math.floor(sk.length * 0.05)]);
  const dist = (f) => Math.hypot(f.x - 80, f.y - 50);
  const row = {
    id: s.id, label: s.label, order: mean(orders), nudged: mean(per.map((f) => f.nudged)), read: mean(per.map((f) => f.read)),
    majority: mean(per.map((f) => f.read - f.skill)), skill: mean(per.map((f) => f.skill)), worst5: mean(low.map((f) => f.skill)),
    lowDist: mean(low.map(dist)), allDist: mean(per.map(dist)), flies: mapForPage,
  };
  out.scenarios.push(row);
  console.log(`${s.label.padEnd(52)}${row.order.toFixed(2).padEnd(16)}${row.nudged.toFixed(2).padEnd(9)}${row.read.toFixed(2).padEnd(7)}${row.majority.toFixed(2).padEnd(11)}${(row.skill >= 0 ? '+' : '') + row.skill.toFixed(3).padEnd(8)}${row.worst5.toFixed(3).padEnd(19)}${row.lowDist.toFixed(0)} vs ${row.allDist.toFixed(0)}`);
}
fs.writeFileSync(path.join(__dirname, 'sweep.json'), JSON.stringify(out));
// For the page: each firefly's uncertainty (bits) about 'nudged or own clock', synced vs lantern, seed 1.
const H = (p) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));
const mapOf = (id) => out.scenarios.find((s) => s.id === id).flies.map((f) => [f.x, f.y, +H(f.nudged).toFixed(3)]);
fs.writeFileSync(path.join(__dirname, 'lantern-data.js'), '// Written by sweep.js (seed 1, dt ' + DT + ' s, 240 s); [x, y, uncertainty in bits] per firefly.\nwindow.LANTERN = ' + JSON.stringify({ dt: DT, sync: mapOf('sync'), lantern: mapOf('lantern'), lanternAt: [80, 50], reach: 22.4 }) + ';\n');
console.log('\nwrote pairs/1-8/sweep.json');
