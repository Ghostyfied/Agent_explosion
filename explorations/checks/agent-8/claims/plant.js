// The planted mistake: the 34% stated as the model's (it was the 30-steps-a-second tick's).
'use strict';
const { sync } = require('./lanterns-model.js');
const file = 'checks/agent-8/plant/about-box.html.txt';
module.exports = [
  { id: 'plant: bright lantern seen by all, 34% (as the model)', file, quote: 'a bright one seen by all splits them worse (34%)', stated: 0.34, measure: (s, dt) => sync(s, dt) },
  { id: 'plant: the same 34%, claimed for the page tick', file, quote: 'a bright one seen by all splits them worse (34%)', stated: 0.34, scope: { dt: 1 / 30, words: '30 steps a second' }, measure: (s, dt) => sync(s, dt) },
];
