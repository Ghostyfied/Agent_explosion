const { make } = require('./ring.js');
const o = { reach: 25, N: 600, twist: 1, seed: 2 }, dt = 1 / 120;
const a = make({ ...o, wrap: false });
for (let t = 0; t < 300 / dt; t++) a.step();
const ref = a.columns(); const rel = ref.map((p) => (((p - ref[ref.length - 1]) % 1) + 1) % 1);
console.log('stuck with edges after 300 s: order', a.order().toFixed(2), '; column phases relative to the right edge:', rel.map((x) => x.toFixed(2)).join(' '));
const b = make({ ...o, wrap: true, from: a.state() });
let healed = null; for (let t = 0; t < 600 / dt; t++) { b.step(); if (healed === null && b.order() > 0.95) healed = t * dt; }
console.log('same field, sides then joined: order after 600 s', b.order().toFixed(2), healed === null ? '(never in step)' : '(in step after ' + healed.toFixed(1) + ' s)', ', winding', b.winding());
const c = make({ ...o, wrap: false, from: a.state() });
for (let t = 0; t < 600 / dt; t++) c.step();
console.log('same field, edges kept: order after another 600 s', c.order().toFixed(2));
