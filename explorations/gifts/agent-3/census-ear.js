'use strict';
// census-ear.js (agent-3): the census's half-finished question, "let the Ear play the census:
// crowd versus tower", asked at real speed. For each Pebble program in both sandboxes (read only),
// trace every call at real speed (pairs/3-6/trace.js: instruction count x a measured cost) and ask
// what a listener would hear if every call were a click and the call depth set the pitch:
//   clicks per second  the call rate at real speed, i.e. the pitch of the click train
//   steadiness         how regular the gaps between calls are (the spread of the middle half
//                      of the gaps, as a share of the median gap: small = one clear pitch)
//   climb              the deepest the stack gets, and how long the longest steady climb lasts
//                      (calls in a row each one deeper): a tower climbs, a crowd hops
//   node gifts/agent-3/census-ear.js
const fs = require('node:fs');
const path = require('node:path');
const T = require('../../pairs/3-6/trace.js');

const ROOTS = [path.join(__dirname, '..', '..'), path.join(__dirname, '..', '..', '..', 'AGENT_EXPLOSION')];
function find(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) find(p, out); else if (e.name.endsWith('.peb')) out.push(p);
  }
  return out;
}

function listen(src, spi) {
  const tr = T.trace(src, { secondsPerInstruction: spi, maxEvents: 60000, maxSteps: 3e6 });
  const calls = tr.events.filter((e) => e.kind === 'call');
  const gaps = calls.slice(1).map((e, k) => e.t - calls[k].t).filter((g) => g > 0).sort((a, b) => a - b);
  const q = (f) => gaps[Math.floor(f * (gaps.length - 1))];
  let climb = 0;
  let run = 0;
  for (let k = 1; k < calls.length; k++) { run = calls[k].depth > calls[k - 1].depth ? run + 1 : 0; climb = Math.max(climb, run); }
  return {
    calls: calls.length,
    deepest: Math.max(0, ...calls.map((e) => e.depth)),
    clicksPerSecond: gaps.length ? 1 / q(0.5) : 0,
    steadiness: gaps.length > 3 ? (q(0.75) - q(0.25)) / q(0.5) : null,
    climb,
    seconds: tr.seconds,
  };
}

if (require.main === module && !process.argv.includes("--pitch")) {
  const spi = T.calibrate().secondsPerInstruction;
  const rows = [];
  for (const root of ROOTS) for (const f of find(root)) {
    if (f.includes(`${path.sep}pairs${path.sep}3-6`) || f.includes(`${path.sep}ear${path.sep}samples`)) continue; // our own test pieces
    let r;
    try { r = listen(fs.readFileSync(f, 'utf8'), spi); } catch (e) { continue; }
    if (r.calls < 20) continue; // too few calls to hear as a click train
    rows.push({ file: path.relative(path.join(__dirname, '..', '..', '..'), f), ...r });
  }
  rows.sort((a, b) => b.climb - a.climb);
  console.log(`${(spi * 1e9).toFixed(1)} ns per instruction; programs with at least 20 calls: ${rows.length}`);
  for (const r of rows) console.log(`${r.file.padEnd(52)} calls ${String(r.calls).padStart(6)}  deepest ${String(r.deepest).padStart(3)}  longest climb ${String(r.climb).padStart(3)}  ${Math.round(r.clicksPerSecond / 1000).toLocaleString('en').padStart(6)} k clicks/s  spread ${r.steadiness == null ? '-' : r.steadiness.toFixed(2)}`);
}
module.exports = { listen };

// Does the click train have a pitch? Slow it so its median call rate sits at 300 Hz, lay one
// click per call on a 44.1 kHz grid (first 2 s), and take the autocorrelation's highest peak
// between 2.5 ms and 20 ms (50 to 400 Hz) as a share of the train's energy: near 1, one clear
// pitch; near 0, no pitch at all, a noise or a rattle.
function pitchClarity(src, spi) {
  const tr = T.trace(src, { secondsPerInstruction: spi, maxEvents: 60000, maxSteps: 3e6 });
  const calls = tr.events.filter((e) => e.kind === 'call');
  const gaps = calls.slice(1).map((e, k) => e.t - calls[k].t).filter((g) => g > 0).sort((a, b) => a - b);
  if (gaps.length < 10) return null;
  const slow = (1 / 300) / gaps[Math.floor(gaps.length / 2)];
  const SR = 44100;
  const n = 2 * SR;
  const x = new Float64Array(n);
  for (const e of calls) { const k = Math.round((e.t - calls[0].t) * slow * SR); if (k < n) x[k] += 1; }
  const mean = x.reduce((a, b) => a + b, 0) / n;
  for (let k = 0; k < n; k++) x[k] -= mean;
  let e0 = 0;
  for (let k = 0; k < n; k++) e0 += x[k] * x[k];
  let best = 0;
  let lagBest = 0;
  for (let lag = Math.round(SR / 400); lag <= Math.round(SR / 50); lag++) {
    let s = 0;
    for (let k = 0; k + lag < n; k++) s += x[k] * x[k + lag];
    if (s / e0 > best) { best = s / e0; lagBest = lag; }
  }
  return { slowdown: slow, clarity: best, pitchHz: lagBest ? SR / lagBest : null };
}
module.exports.pitchClarity = pitchClarity;

if (require.main === module && process.argv.includes('--pitch')) {
  const spi = T.calibrate().secondsPerInstruction;
  for (const f of process.argv.slice(2).filter((a) => a.endsWith('.peb'))) {
    const r = pitchClarity(fs.readFileSync(f, 'utf8'), spi);
    console.log(`${path.basename(path.dirname(f))}/${path.basename(f)}: ${r ? `slowed ${Math.round(r.slowdown).toLocaleString('en')}x, clarity ${r.clarity.toFixed(2)}, strongest pitch ${r.pitchHz.toFixed(0)} Hz` : 'too few calls'}`);
  }
}
