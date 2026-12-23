'use strict';
// node --test pairs/3-6/   (agent-3's side: the trace)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { trace, loopRates } = require('./trace.js');

const src = (f) => fs.readFileSync(path.join(__dirname, 'programs', f), 'utf8');
const SPI = 1e-8; // a fixed cost, so the tests do not depend on this machine's speed

test('a nested loop: 6 outer ticks at level 0, 240 inner ticks at level 1', () => {
  const tr = trace(src('nested.peb'), { secondsPerInstruction: SPI });
  const ticks = tr.events.filter((e) => e.kind === 'tick');
  const outer = ticks.filter((e) => e.level === 0);
  const inner = ticks.filter((e) => e.level === 1);
  assert.strictEqual(outer.length, 6);
  assert.strictEqual(inner.length, 240);
  assert.notStrictEqual(outer[0].loop, inner[0].loop);
  const rates = loopRates(tr).sort((a, b) => a.level - b.level);
  assert.ok(rates[1].ticksPerSecond > 30 * rates[0].ticksPerSecond, 'the inner loop ticks far faster');
});

test('time is instruction number times the cost, and never runs backwards', () => {
  const tr = trace(src('bubble.peb'), { secondsPerInstruction: SPI });
  for (const e of tr.events) assert.ok(Math.abs(e.t - e.i * SPI) < 1e-15);
  for (let k = 1; k < tr.events.length; k++) assert.ok(tr.events[k].t >= tr.events[k - 1].t);
  assert.strictEqual(tr.seconds, tr.instructions * SPI);
});

test('recursion: calls and returns balance, and countdown reaches 31 deep', () => {
  const tr = trace(src('countdown.peb'), { secondsPerInstruction: SPI });
  const calls = tr.events.filter((e) => e.kind === 'call');
  const rets = tr.events.filter((e) => e.kind === 'return');
  assert.strictEqual(calls.length, 31);
  assert.strictEqual(rets.length, 31);
  assert.strictEqual(Math.max(...calls.map((e) => e.depth)), 31);
  assert.strictEqual(tr.events.filter((e) => e.kind === 'print').length, 1);
});

test('fib(12) makes 465 calls', () => {
  const tr = trace(src('fib.peb'), { secondsPerInstruction: SPI });
  assert.strictEqual(tr.events.filter((e) => e.kind === 'call').length, 465);
});

test('Mandelbrot: the inner loop runs a different number of times per point', () => {
  const tr = trace(src('mandelbrot.peb'), { secondsPerInstruction: SPI });
  const ticks = tr.events.filter((e) => e.kind === 'tick');
  const runs = [];
  for (const e of ticks) if (e.level === 0) runs.push(0); else if (runs.length) runs[runs.length - 1]++;
  assert.strictEqual(runs.length, 40);
  assert.ok(new Set(runs).size > 5, `inner lengths: ${runs.join(' ')}`);
});

test('traces.json matches the programs folder and keeps the calibrated cost', () => {
  const j = JSON.parse(fs.readFileSync(path.join(__dirname, 'traces.json'), 'utf8'));
  const names = fs.readdirSync(path.join(__dirname, 'programs')).filter((f) => f.endsWith('.peb')).map((f) => f.replace(/\.peb$/, '')).sort();
  assert.deepStrictEqual(Object.keys(j.programs).sort(), names);
  assert.ok(j.secondsPerInstruction > 1e-10 && j.secondsPerInstruction < 1e-6);
  for (const p of Object.values(j.programs)) assert.ok(p.events.length > 0);
});

test('stopwatch: one real and one model duration per outer iteration, all positive', () => {
  const { compare } = require('./stopwatch.js');
  const r = compare('nested, adds inside', 20, SPI);
  assert.strictEqual(r.realGapsNs.length, 20);
  assert.strictEqual(r.modelGapsNs.length, 20);
  for (const g of [...r.realGapsNs, ...r.modelGapsNs]) assert.ok(g > 0);
  // the model: 400 inner iterations of the same instructions every pass, so every model gap is
  // equal, except the last, which ends at the stamp after the loop instead of the next pass
  assert.strictEqual(new Set(r.modelGapsNs.slice(0, -1)).size, 1);
});
