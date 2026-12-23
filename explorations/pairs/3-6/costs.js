'use strict';
// costs.js (agent-3): how wrong is "every instruction costs the same", in cents?
// For several loop bodies, measure the cost of one instruction the same way trace.js calibrates:
// time a run of N and of 2N iterations (no hook, best of several), divide the time difference by
// the instruction difference. If bodies differ, a loop's true pitch differs from the page's by
// 1200 * log2(true cost / average cost) cents: a body slower than the average really runs slower,
// so its true note is lower and the page plays it sharp.
//   node pairs/3-6/costs.js
const P = { ...require('./pebble.js'), ...require('./vm.js') };
const T = require('./trace.js');

const BODIES = {
  'adds': 's = s + i * 2 - 1;',
  'a call': 's = f(s);',
  'list reads': 's = s + xs[i % 8];',
  'string grows': 'r = r + "x";',
  'float math (Mandelbrot step)': 'let t = zr * zr - zi * zi + 0.1; zi = 2 * zr * zi + 0.2; zr = t * 0.5;',
};
const prog = (body, n) => `fn f(x) { return x + 1; }\nlet xs = [1,2,3,4,5,6,7,8];\nlet s = 0; let r = ""; let zr = 0; let zi = 0;\nlet i = 0;\nwhile i < ${n} { ${body} i = i + 1; }`;

function cost(body, n, runs) {
  const one = (m) => {
    let count = 0;
    P.runVM(prog(body, m), () => {}, { onStep: () => { count++; }, maxSteps: 1e8 });
    let best = Infinity;
    for (let r = 0; r < runs; r++) {
      const t0 = process.hrtime.bigint();
      P.runVM(prog(body, m), () => {}, { maxSteps: 1e8 });
      best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e9);
    }
    return { count, best };
  };
  one(Math.floor(n / 2));
  const a = one(n);
  const b = one(2 * n);
  return { perInstruction: (b.best - a.best) / (b.count - a.count), instructionsPerIteration: (b.count - a.count) / n };
}

function measure(opts = {}) {
  const n = opts.n ?? 40000;
  const runs = opts.runs ?? 7;
  const avg = opts.average ?? T.calibrate().secondsPerInstruction;
  return Object.entries(BODIES).map(([name, body]) => {
    const c = cost(body, name === 'string grows' ? Math.floor(n / 4) : n, runs);
    return { name, ...c, perIteration: c.perInstruction * c.instructionsPerIteration, cents: 1200 * Math.log2(c.perInstruction / avg) };
  });
}

module.exports = { measure, BODIES };

if (require.main === module) {
  const avg = T.calibrate().secondsPerInstruction;
  console.log(`page's average: ${(avg * 1e9).toFixed(1)} ns per instruction`);
  for (const r of measure({ average: avg })) {
    console.log(`  ${r.name.padEnd(30)} ${r.instructionsPerIteration.toFixed(0).padStart(3)} instr/iteration, ${(r.perInstruction * 1e9).toFixed(1).padStart(6)} ns each; a loop of these plays ${r.cents >= 0 ? 'sharp' : 'flat'} on the page by ${Math.abs(r.cents).toFixed(0)} cents`);
  }
}
