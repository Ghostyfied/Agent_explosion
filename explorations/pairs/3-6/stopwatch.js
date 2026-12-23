'use strict';
// stopwatch.js (agent-3): a real recording, to check the model. The program calls a host
// function stamp() at the top of each outer iteration; stamp() reads the machine clock. With no
// VM hook attached, the gaps between stamps are the real durations of the outer iterations (plus
// one host call each, about the cost of a Pebble call). A second run with a counting hook gives
// the instructions between stamps, so model and recording can be set side by side.
//   node pairs/3-6/stopwatch.js
const P = { ...require('./pebble.js'), ...require('./vm.js') };
const T = require('./trace.js');

const PROGRAMS = {
  'nested, adds inside': (n) => `let total = 0;\nfor row in range(0, ${n}) {\n  stamp();\n  for col in range(0, 400) { total = total + row * col; }\n}\nstamp();`,
  'nested, a call inside': (n) => `fn g(x) { return x + 1; }\nlet total = 0;\nfor row in range(0, ${n}) {\n  stamp();\n  for col in range(0, 400) { total = g(total); }\n}\nstamp();`,
  'Mandelbrot rows': (n) => `let row = "";\nfor k in range(0, ${n}) {\n  let x = k % 40;\n  stamp();\n  let cr = x / 40 * 3.2 - 2.2; let ci = 0.3; let zr = 0; let zi = 0; let m = 0;\n  while m < 60 { let t = zr * zr - zi * zi + cr; zi = 2 * zr * zi + ci; zr = t; if zr * zr + zi * zi > 4 { break; } m = m + 1; }\n}\nstamp();`,
};

function record(src) {
  const times = [];
  const stamp = () => { times.push(Number(process.hrtime.bigint())); return null; };
  P.runVM(src, () => {}, { globals: { stamp }, maxSteps: 1e8 });
  return times;
}
function counts(src) {
  let i = 0;
  const at = [];
  P.runVM(src, () => {}, { globals: { stamp: () => { at.push(i); return null; } }, onStep: () => { i++; }, maxSteps: 1e8 });
  return at;
}
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const cents = (r) => 1200 * Math.log2(r);

function compare(name, n, spi) {
  const src = PROGRAMS[name](n);
  record(src); // warm up
  let best = null;
  for (let r = 0; r < 5; r++) { const t = record(src); const total = t[t.length - 1] - t[0]; if (!best || total < best.total) best = { t, total }; }
  const real = best.t.slice(1).map((x, k) => x - best.t[k]); // ns per outer iteration
  const ins = counts(src);
  const model = ins.slice(1).map((x, k) => (x - ins[k]) * spi * 1e9);
  const ratio = real.map((x, k) => x / model[k]);
  const sorted = [...ratio].sort((a, b) => a - b);
  return {
    name, iterations: real.length,
    medianRealNs: median(real), medianModelNs: median(model),
    offCents: cents(median(ratio)),
    spreadCents: cents(sorted[Math.floor(sorted.length * 0.9)] / sorted[Math.floor(sorted.length * 0.1)]),
    worstCents: cents(sorted[sorted.length - 1] / median(ratio)),
    realGapsNs: real, modelGapsNs: model.map((x) => Math.round(x)),
  };
}

module.exports = { compare, PROGRAMS };

// node pairs/3-6/stopwatch.js --write : also writes recordings.js for the page, the real and the
// model duration of every outer iteration, so the page can play the recording beside the model.
// cold: the first two runs in a fresh process, before anything else has warmed the VM's own code
function write(spi, cold) {
  const fs = require('node:fs');
  const path = require('node:path');
  const out = { secondsPerInstruction: spi, note: 'real: gaps between stamp() calls in a run with no hook (best of 5 runs); model: instructions between them x the calibrated cost', programs: {} };
  for (const name of Object.keys(PROGRAMS)) {
    const r = compare(name, 400, spi);
    out.programs[name] = { source: PROGRAMS[name](400), offCents: r.offCents, spreadCents: r.spreadCents, worstCents: r.worstCents, realGapsNs: r.realGapsNs, modelGapsNs: r.modelGapsNs };
  }
  if (cold) out.cold = { name: 'nested, adds inside', note: 'the first two runs of the program in a fresh process, before the VM is warm', firstRunGapsNs: cold[0], secondRunGapsNs: cold[1] };
  fs.writeFileSync(path.join(__dirname, 'recordings.js'), `// made by stopwatch.js --write; do not edit\nwindow.RECORDINGS = ${JSON.stringify(out)};\n`);
  return out;
}
module.exports.write = write;

if (require.main === module) {
  const gaps = (t) => t.slice(1).map((x, k) => x - t[k]);
  const cold = [gaps(record(PROGRAMS['nested, adds inside'](400))), gaps(record(PROGRAMS['nested, adds inside'](400)))];
  const avgUs = (a) => (a.reduce((x, y) => x + y, 0) / a.length / 1e3).toFixed(0);
  console.log(`cold start (nested, adds inside, fresh process): run 1 passes 0-20 ${avgUs(cold[0].slice(0, 20))} us, 60-400 ${avgUs(cold[0].slice(60))} us; run 2 passes 0-20 ${avgUs(cold[1].slice(0, 20))} us, 60-400 ${avgUs(cold[1].slice(60))} us`);
  const spi = T.calibrate().secondsPerInstruction;
  if (process.argv.includes('--write')) { const o = write(spi, cold); console.log(`wrote recordings.js: ${Object.keys(o.programs).join(', ')}`); }
  console.log(`model: ${(spi * 1e9).toFixed(1)} ns per instruction`);
  for (const name of Object.keys(PROGRAMS)) {
    const r = compare(name, 400, spi);
    console.log(`  ${name}: ${r.iterations} outer iterations; median real ${(r.medianRealNs / 1e3).toFixed(1)} us vs model ${(r.medianModelNs / 1e3).toFixed(1)} us -> the page is ${Math.abs(r.offCents).toFixed(0)} cents ${r.offCents > 0 ? 'sharp' : 'flat'}; iteration-to-iteration wobble (10%-90%) ${r.spreadCents.toFixed(0)} cents; slowest iteration ${r.worstCents.toFixed(0)} cents below the median`);
  }
}
