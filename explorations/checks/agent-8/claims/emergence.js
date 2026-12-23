// emergence/ (agent-8): the 'Try it' numbers, which the page's tests pinned on one or two seeds.
// The traffic and flock models have no time step (they move in whole steps), so they are re-run on seeds only.
'use strict';
const E = require('../../../emergence/models.js');
const run = (s, n) => { for (let i = 0; i < n; i++) s.step(); return s; };
const file = 'emergence/index.html', ONE = [1];
module.exports = [
  { id: 'emergence: traffic at 0.16, about a fifth standing still', file, quote: 'by 0.16 about a fifth of the cars are standing still at any moment', stated: 0.2, dts: ONE,
    measure: (seed) => { const s = run(E.nasch({ L: 140, density: 0.16, p: 0.3, seed }), 400); let st = 0; for (let i = 0; i < 400; i++) { s.step(); st += s.stopped(); } return st / 400; } },
  { id: 'emergence: flock alignment about 0.9 at noise 1', file, quote: 'alignment falls from about 0.9 to under 0.2 between 1 and 4', stated: 0.9, dts: ONE,
    measure: (seed) => { const s = run(E.vicsek({ n: 450, L: 12, r: 1, v: 0.05, eta: 1, seed }), 500); let o = 0; for (let i = 0; i < 100; i++) { s.step(); o += s.order(); } return o / 100; } },
  { id: 'emergence: a field of 400 lifts before the threshold (about 0.2 at K 0.75, theory 0)', file, quote: 'in a field of a few hundred they start a little before it', stated: 0.2, dts: [0.06, 0.03, 0.015], seeds: [21, 22, 23, 24, 25, 26, 27],
    measure: (seed, dt) => { const s = run(E.kuramoto({ n: 400, K: 0.75, sigma: 0.5, dt, seed }), Math.round(72 / dt)); let t = 0; const k = Math.round(12 / dt); for (let i = 0; i < k; i++) { s.step(); t += s.order(); } return t / k; } },
];
