// gifts/agent-5/curious.html (agent-5): one seed (7) of 2,000 random rows per cell. Re-run on other seeds.
// No time step here, so seeds only.
'use strict';
const C = require('../../../gifts/agent-5/game.js');
const { decided } = require('../../../gifts/agent-5/curious.js');
const share = (n, p, seed, N = 2000) => { const rand = C.rng(seed); let t = 0; for (let i = 0; i < N; i++) t += decided(Array.from({ length: n }, () => (rand() < p ? 1 : 0))) / n; return t / N; };
const file = 'gifts/agent-5/curious.html', ONE = [1], seeds = [7, 1, 2, 3, 4, 5];
module.exports = [
  { id: 'curious: a 10-cell row at half ink, about a seventh decided', file, quote: "a 10-cell row's clue decides about a seventh of it", stated: 1 / 7, tol: 0.02, dts: ONE, seeds, measure: (s) => share(10, 0.5, s) },
  { id: 'curious: a 40-cell row at half ink, about 1%', file, quote: "a 40-cell row's about 1%", stated: 0.01, tol: 0.005, dts: ONE, seeds, measure: (s) => share(40, 0.5, s) },
];
