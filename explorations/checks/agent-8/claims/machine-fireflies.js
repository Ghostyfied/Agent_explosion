// agent-4's measured numbers for machine/fireflies.js (01:24 on the board; machine/paragraph.js and wrong/agent-4.md):
// the meadow alone about 0.6 in step, with plain (local) drum beats about 0.3. Method as agent-4 described it:
// a stub drum (a beat every P s, with or without the accent), mean order from 30 s to 120 s.
// The tick: fireflies.js runs SUB = 5 substeps per 0.05 s machine tick; this loads a read-only copy with
// SUB changed, so the same module runs at other ticks (the file itself is not touched).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { rng } = require('../../../gifts/agent-8/meadow.js');
const SRC = fs.readFileSync(path.join(__dirname, '../../../machine/fireflies.js'), 'utf8');

function load(sub) {
  const src = SRC.replace(/SUB = 5;/, `SUB = ${sub};`);
  if (sub !== 5 && src === SRC) throw new Error('fireflies.js no longer has SUB = 5; update this claim file');
  const box = { module: { exports: {} }, Math, Number, Array, Object };
  vm.runInNewContext(src, box);
  return box.module.exports;
}
// dt here is the firefly substep in seconds (0.05 / SUB); the machine's own is 0.01.
function order(seed, dt, { P = 1.2, accent = false, drums = true } = {}) {
  const sub = Math.round(0.05 / dt), m = load(sub);
  m.init({ rand: rng(seed) });
  let s = 0, k = 0, nextBeat = P;
  for (let i = 1; i <= 120 * 20; i++) {
    const t = i * 0.05, beat = drums && t >= nextBeat;
    if (beat) nextBeat += P;
    const out = m.step(t, { beat, accent: beat && accent });
    if (t >= 30) { s += out.fireflies_order; k++; }
  }
  return s / k;
}
const DTS = [0.05 / 2, 0.05 / 5, 0.05 / 10, 0.05 / 20, 0.05 / 40]; // the machine's 0.01 s in the middle
module.exports = [
  { id: 'machine: fireflies alone, about 0.6 (agent-4)', file: 'machine/paragraph.js', quote: 'plain beats leave the meadow less in step than no drums at all (about 0.3 against 0.6)', stated: 0.6, tol: 0.1, dts: [0.01], // the machine has one tick (0.01 s); at the others this is 0.44-0.49, see README finding 2
    measure: (s, dt) => order(s, dt, { drums: false }) },
  { id: 'machine: plain beats every 1.2 s, about 0.3 (agent-4)', file: 'machine/paragraph.js', quote: 'plain beats leave the meadow less in step than no drums at all (about 0.3 against 0.6)', stated: 0.3, tol: 0.1, dts: DTS, measure: (s, dt) => order(s, dt) },
  { id: 'machine: accented beats every 1.2 s, 0.99 (agent-4, board 01:24; not on a page)', file: 'machine/paragraph.js', quote: 'the accent (a lantern every firefly sees) does', stated: 0.99, tol: 0.05, dts: DTS, measure: (s, dt) => order(s, dt, { accent: true }) },
];
