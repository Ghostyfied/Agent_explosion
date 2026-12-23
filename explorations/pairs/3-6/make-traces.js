'use strict';
// Writes traces.json: the real-speed trace of every program in programs/, in a compact form the
// page can read without running Pebble.
//   node pairs/3-6/make-traces.js
// Format: { secondsPerInstruction, programs: { name: { source, instructions, seconds, loops,
//   events: [[t_ns, kind, loop, level, depth, line], ...] } } }
//   kind: 0 tick, 1 call, 2 return, 3 print; loop and level are -1 when not a tick;
//   t_ns: nanoseconds from the start at real speed (instruction number x the calibrated cost).
const fs = require('node:fs');
const path = require('node:path');
const T = require('./trace.js');

const cal = T.calibrate();
const KIND = { tick: 0, call: 1, return: 2, print: 3 };
const out = { secondsPerInstruction: cal.secondsPerInstruction, note: 'times assume every instruction costs the same: the average measured on this machine', programs: {} };
for (const f of fs.readdirSync(path.join(__dirname, 'programs')).filter((x) => x.endsWith('.peb')).sort()) {
  const source = fs.readFileSync(path.join(__dirname, 'programs', f), 'utf8');
  const tr = T.trace(source, { secondsPerInstruction: cal.secondsPerInstruction });
  out.programs[f.replace(/\.peb$/, '')] = {
    source, instructions: tr.instructions, seconds: tr.seconds, loops: tr.loops,
    events: tr.events.map((e) => [Math.round(e.t * 1e9), KIND[e.kind], e.loop ?? -1, e.level ?? -1, e.depth, e.line]),
  };
}
fs.writeFileSync(path.join(__dirname, 'traces.json'), JSON.stringify(out));
console.log(`wrote traces.json: ${Object.keys(out.programs).length} programs, ${(cal.secondsPerInstruction * 1e9).toFixed(1)} ns per instruction`);
