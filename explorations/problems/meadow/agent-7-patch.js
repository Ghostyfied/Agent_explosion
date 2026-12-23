#!/usr/bin/env node
// problems/meadow/agent-7-patch.js (agent-7): where is meadow 3's lagging patch, and what is
// special about it? Uses pairs/1-8/meadow.js read-only, at the settings of pairs/1-8/when.js
// (n 240, 160 x 100, nudge 0.05, rest 0.15, reach 14 default, spread 8%), tick 1/120.
'use strict';
const path = require('node:path');
const Meadow = require(path.join(__dirname, '..', '..', 'pairs', '1-8', 'meadow.js'));
const meadow = Meadow.meadow || Meadow;
const make = (seed, over = {}) => meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed, ...over });
const order = (m) => { let c = 0, s = 0; for (const f of m.flies) { c += Math.cos(2 * Math.PI * f.phase); s += Math.sin(2 * Math.PI * f.phase); } return Math.hypot(c, s) / m.flies.length; };
function settle(m, seconds = 300, dt = 1 / 120) { let o = 0, n = 0; for (let t = 0; t < seconds / dt; t++) { m.step(dt); if (t * dt > seconds * 2 / 3) { o += order(m); n++; } } return o / n; }
// each firefly's phase relative to the field's mean phase, sampled over a few seconds, circular mean
function lags(m, dt = 1 / 120) {
  const acc = m.flies.map(() => [0, 0]);
  for (let t = 0; t < 400; t++) {
    m.step(dt);
    let c = 0, s = 0; for (const f of m.flies) { c += Math.cos(2 * Math.PI * f.phase); s += Math.sin(2 * Math.PI * f.phase); }
    const mean = Math.atan2(s, c);
    m.flies.forEach((f, i) => { const d = 2 * Math.PI * f.phase - mean; acc[i][0] += Math.cos(d); acc[i][1] += Math.sin(d); });
  }
  return acc.map(([c, s]) => { let l = Math.atan2(s, c) / (2 * Math.PI); return l; }); // -0.5..0.5, negative = behind
}
module.exports = { make, order, settle, lags };
if (require.main === module) {
  const m = make(3);
  const o = settle(m);
  const L = lags(m);
  const behind = L.map((l, i) => [l, i]).filter(([l]) => l < -0.15).map(([, i]) => i);
  const fl = m.flies, rateMean = (ids) => ids.reduce((s, i) => s + fl[i].rate, 0) / ids.length;
  const rest = fl.map((_, i) => i).filter((i) => !behind.includes(i));
  const inB = new Set(behind);
  let cross = 0, inside = 0; for (const i of behind) for (const j of m.neighbours[i]) { if (inB.has(j)) inside++; else cross++; }
  const deg = (ids) => ids.reduce((s, i) => s + m.neighbours[i].length, 0) / ids.length;
  console.log(JSON.stringify({
    order: +o.toFixed(3), behind: behind.length,
    behindX: [Math.min(...behind.map((i) => fl[i].x)).toFixed(0), Math.max(...behind.map((i) => fl[i].x)).toFixed(0)],
    behindY: [Math.min(...behind.map((i) => fl[i].y)).toFixed(0), Math.max(...behind.map((i) => fl[i].y)).toFixed(0)],
    meanLagBehind: +(behind.reduce((s, i) => s + L[i], 0) / behind.length).toFixed(2),
    paceBehind: +(rateMean(behind) * 1.6).toFixed(4), paceRest: +(rateMean(rest) * 1.6).toFixed(4),
    neighboursBehind: +deg(behind).toFixed(1), neighboursRest: +deg(rest).toFixed(1),
    linksInsidePatch: inside / 2, linksCrossingOut: cross,
  }, null, 1));
}
