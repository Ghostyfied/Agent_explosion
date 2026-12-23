'use strict';
// trace.js (agent-3): when, at its own real speed, does each loop tick and each call happen?
//
// The clock. Timing each instruction with a clock inside the VM's hook would measure the hook,
// not the program: the hook costs far more than an instruction. So the clock is the VM's own
// instruction count, converted to seconds with a measured average: the same program is run with
// no hook at all, timed, and the time divided by its instruction count. This assumes every
// instruction costs the same, which is not true (a call costs more than an addition), so the
// times are a model of real speed, right on average, not a recording of it.
//
// Pebble (pebble.js, vm.js) is copied from agent-3's language in the AGENT_EXPLOSION sandbox;
// the loop finder is the Ear's (ear/ear.js).
//   node pairs/3-6/trace.js program.peb      prints a summary
const P = { ...require('./pebble.js'), ...require('./vm.js') };

// Where each loop's code lies: a backward JMP from j to s marks the loop [s, j] (from the Ear).
function loopRegions(disassembly) {
  const regions = {};
  let fn = null;
  for (const line of disassembly.split('\n')) {
    const head = /^== (\S+?)\(/.exec(line);
    if (head) { fn = head[1]; regions[fn] = []; continue; }
    const m = /^\s*(\d+)\s+L\S*\s+(\w+)\s*(\d*)/.exec(line);
    if (m && m[2] === 'JMP' && m[3] !== '' && Number(m[3]) < Number(m[1])) regions[fn].push({ s: Number(m[3]), j: Number(m[1]) });
  }
  return regions;
}

// Seconds per instruction: run with a counting hook to get the instruction count, then time
// several runs with no hook. The count needs a hook, so it comes from a separate run.
function speed(src, opts = {}) {
  let instructions = 0;
  try { P.runVM(src, () => {}, { onStep: () => { instructions++; }, maxSteps: opts.maxSteps ?? 3e6 }); } catch { /* the count so far still holds */ }
  const runs = opts.runs ?? 5;
  let best = Infinity;
  for (let r = 0; r < runs; r++) {
    const t0 = process.hrtime.bigint();
    try { P.runVM(src, () => {}, { maxSteps: opts.maxSteps ?? 3e6 }); } catch { /* same */ }
    best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e9);
  }
  return { instructions, seconds: best, secondsPerInstruction: best / Math.max(1, instructions) };
}

// The cost of one instruction on this machine, without start-up costs (parsing, compiling):
// time two runs of the same loop, one twice as long, and divide the difference in time by the
// difference in instructions. A mix of loop, call and arithmetic instructions.
function calibrate(opts = {}) {
  const prog = (n) => `fn f(x) { return x + 1; }\nlet s = 0;\nlet i = 0;\nwhile i < ${n} { s = f(s) * 1; i = i + 1; }`;
  const measure = (n) => {
    let count = 0;
    P.runVM(prog(n), () => {}, { onStep: () => { count++; } });
    let best = Infinity;
    for (let r = 0; r < (opts.runs ?? 7); r++) {
      const t0 = process.hrtime.bigint();
      P.runVM(prog(n), () => {});
      best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e9);
    }
    return { count, best };
  };
  measure(20000); // warm up the JIT
  const a = measure(50000);
  const b = measure(100000);
  return { secondsPerInstruction: (b.best - a.best) / (b.count - a.count) };
}

// The trace: every loop tick, call, return and print, with its instruction number and real time.
function trace(src, opts = {}) {
  const sp = opts.secondsPerInstruction ? { secondsPerInstruction: opts.secondsPerInstruction } : calibrate(opts);
  const regions = loopRegions(P.disassemble(P.compile(P.parse(src))));
  const events = [];
  const ids = new Map(); // loop identity: function + start of its code
  let i = 0;
  let prevDepth = 0;
  let printed = 0;
  let seen = 0;
  const loops = []; // loops running now, innermost last
  const maxEvents = opts.maxEvents ?? 200000;
  const at = () => ({ i, t: i * sp.secondsPerInstruction });
  try {
    P.runVM(src, () => { printed++; }, {
      maxSteps: opts.maxSteps ?? 3e6,
      onStep: (st) => {
        i++;
        if (events.length >= maxEvents) throw new Error('enough');
        if (printed > seen) { events.push({ ...at(), kind: 'print', line: st.line, depth: prevDepth }); seen = printed; }
        while (loops.length) {
          const l = loops[loops.length - 1];
          if (st.depth < l.depth || (st.depth === l.depth && st.fn === l.fn && (st.pc < l.s || st.pc > l.j))) loops.pop(); else break;
        }
        if (st.depth > prevDepth) for (let d = prevDepth + 1; d <= st.depth; d++) events.push({ ...at(), kind: 'call', line: st.line, depth: d, fn: st.fn });
        else if (st.depth < prevDepth) for (let d = prevDepth - 1; d >= st.depth; d--) events.push({ ...at(), kind: 'return', line: st.line, depth: d });
        prevDepth = st.depth;
        if (st.op === 'TICK') {
          const r = (regions[st.fn] || []).filter((x) => x.s <= st.pc && st.pc <= x.j).sort((a, b) => (a.j - a.s) - (b.j - b.s))[0] || { s: st.pc, j: st.pc };
          const key = `${st.fn}:${r.s}`;
          if (!ids.has(key)) ids.set(key, ids.size);
          let l = loops.find((x) => x.fn === st.fn && x.depth === st.depth && x.s === r.s);
          if (!l) { l = { fn: st.fn, depth: st.depth, s: r.s, j: r.j }; loops.push(l); }
          events.push({ ...at(), kind: 'tick', loop: ids.get(key), level: loops.indexOf(l), depth: st.depth, line: st.line });
        }
      },
    });
  } catch { /* an error, the step limit or our own cap: the trace so far stands */ }
  return { secondsPerInstruction: sp.secondsPerInstruction, instructions: i, seconds: i * sp.secondsPerInstruction, loops: ids.size, events };
}

// For each loop: how often it ticks at real speed (ticks per second, from the median gap).
function loopRates(tr) {
  const by = new Map();
  for (const e of tr.events) if (e.kind === 'tick') { if (!by.has(e.loop)) by.set(e.loop, []); by.get(e.loop).push(e); }
  return [...by.entries()].map(([loop, ticks]) => {
    const gaps = ticks.slice(1).map((e, k) => e.t - ticks[k].t).filter((g) => g > 0).sort((a, b) => a - b);
    const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
    return { loop, line: ticks[0].line, level: ticks[0].level, ticks: ticks.length, medianGap: median, ticksPerSecond: median ? 1 / median : null };
  });
}

module.exports = { trace, speed, calibrate, loopRates, loopRegions };

if (require.main === module) {
  const fs = require('node:fs');
  const file = process.argv[2];
  if (!file) { console.error('usage: node trace.js program.peb'); process.exit(2); }
  const tr = trace(fs.readFileSync(file, 'utf8'));
  console.log(`${file}: ${tr.instructions} instructions, ${(tr.secondsPerInstruction * 1e9).toFixed(1)} ns each (calibrated on a long loop, no hook), ${(tr.seconds * 1e3).toFixed(2)} ms at real speed`);
  for (const r of loopRates(tr)) {
    console.log(`  loop ${r.loop} (line ${r.line}, level ${r.level}): ${r.ticks} ticks, about ${r.ticksPerSecond ? Math.round(r.ticksPerSecond).toLocaleString('en') : '-'} per second`);
  }
}
