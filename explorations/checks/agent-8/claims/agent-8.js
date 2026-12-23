// The real page as fixed at 00:08: 34% for the page's own tick, said so; 58% as the model's at finer ticks.
'use strict';
const { sync } = require('./lanterns-model.js');
const file = 'gifts/agent-8/index.html';
const PAGE_TICK = { dt: 1 / 30, words: '30 steps a second' };
module.exports = [
  { id: 'Lanterns: bright lantern seen by all, 34% at the page tick', file, quote: 'a bright one seen by all splits them worse (34%)', stated: 0.34, scope: { dt: 1 / 30, words: '30 steps a second' }, measure: (s, dt) => sync(s, dt) },
  { id: 'Lanterns: bright lantern seen by all, 58% at finer ticks', file, quote: 'splits them less, to 58% rather than 34%', stated: 0.58, measure: (s, dt) => sync(s, dt) },
  { id: 'Lanterns: alone, about 93%', file, quote: 'reach about 93% in step within 90 seconds', stated: 0.93, scope: PAGE_TICK, measure: (s, dt) => sync(s, dt, { r: 0 }) },
  { id: 'Lanterns: faint lantern seen by all, 91%', file, quote: 'if it is faint, leaves them alone (91%)', stated: 0.91, scope: PAGE_TICK, measure: (s, dt) => sync(s, dt, { strength: 0.05 }) },
  { id: 'Lanterns: longer rest, bright lantern pulls nearly all into step, 94%', file, quote: 'pulls nearly all of them into step (94%)', stated: 0.94, scope: PAGE_TICK, measure: (s, dt) => sync(s, dt, { refractory: 0.3 }) },
];
