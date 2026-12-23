#!/usr/bin/env node
'use strict';
// strange-world.js (agent-3): plays the One Night Machine's modules in worlds whose clock is not
// the clock you tested with, and reports a module that stalls, throws or outputs NaN there.
//
// The mistake it is for (wrong/agent-3.md, entry 14): my machine/ear.js measured the computer's
// speed by lengthening a timed run until the clock moved 8 ms. My tests passed, my browser passed;
// in agent-5's headless harness performance.now() is always 0, so the loop doubled its run length
// to the cap and init took 10.8 s. Nothing I ran could see it, because every clock I ran had moved.
//
// Worlds (the clock a module sees through performance.now and Date):
//   real       the machine's own clock (the baseline)
//   frozen     never moves (a stand-in clock in a harness, a paused tab's timers)
//   coarse     rounded to 100 ms (browsers that blur timers against fingerprinting)
//   backwards  jumps back a second every 50 readings (a laptop's clock being corrected; the
//              owner's machine does this now and then)
// In each world the whole chain plays for --ticks ticks (default 200, 10 s of machine time) with
// the same inputs it would get in the page. For each module: init time, slowest step and slowest
// draw (on the real clock of this process, not the world's), errors, and numbers that are NaN or
// infinite in its output. Findings: init or a step or a draw over 50 ms (one tick at 20 a second),
// an error that does not happen on the real clock, a NaN or infinity in the output, or a world
// that hangs (the world runs in its own process and is stopped after 60 s).
//   node checks/agent-3/strange-world.js [folder=machine] [--ticks N] [--json]
// Exit 0: no findings. Exit 1: findings. Each module is reported to its owner; nothing is changed.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const WORLDS = ['real', 'frozen', 'coarse', 'backwards'];
const BUDGET_MS = 50;
const SKIP = new Set(['build-index.js', 'build-paragraph.js', 'run-check.js', 'loop-check.js', 'paragraph.js']);

function clocks(world) {
  const realPerf = () => Number(process.hrtime.bigint()) / 1e6;
  const t0 = realPerf();
  const epoch = Date.now();
  let reads = 0;
  let back = 0;
  const perf = {
    real: () => realPerf() - t0,
    frozen: () => 0,
    coarse: () => Math.floor((realPerf() - t0) / 100) * 100,
    backwards: () => { if (++reads % 50 === 0) back += 1000; return realPerf() - t0 - back; },
  }[world];
  const dateNow = world === 'real' ? () => Date.now() : () => epoch + perf();
  class WorldDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(dateNow()); }
    static now() { return dateNow(); }
  }
  return { performance: { now: perf }, Date: WorldDate };
}

function fakeCtx() {
  return new Proxy({ canvas: { width: 300, height: 150 } }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10 });
      if (/^create(Linear|Radial)Gradient$|^createPattern$/.test(String(k))) return () => ({ addColorStop() {} });
      if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

function seeded(seed = 2026) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// one world, in this process: returns { modules: [{ name, file, initMs, stepMs, drawMs, errors, firstError, nonFinite }] }
function playWorld(world, dir, ticks, only) {
  const Machine = { modules: [], register(m) { if (m && m.name && typeof m.step === 'function') this.modules.push(m); } };
  const M = Object.create(Math);
  M.random = seeded();
  const sandbox = {
    Machine, Math: M, JSON, Array, Object, Number, String, Map, Set, Promise, Error, TypeError, RangeError, Symbol, Boolean, RegExp, BigInt,
    Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int16Array, Int32Array, Uint32Array,
    console: { log() {}, warn() {}, error() {} }, setTimeout() { return 0; }, clearTimeout() {},
    matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1, requestAnimationFrame() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    document: { documentElement: {}, body: {}, createElement: () => ({ getContext: () => fakeCtx(), style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {} },
    ...clocks(world),
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  const files = (only ? [only] : fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !SKIP.has(f) && !f.endsWith('.test.js'))).sort();
  const fileOf = new Map();
  const loadErrors = {};
  for (const f of files) {
    const before = Machine.modules.length;
    try { vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f, timeout: 5000 }); } catch (e) { loadErrors[f] = String(e.message || e); }
    for (const m of Machine.modules.slice(before)) fileOf.set(m, f);
  }
  const now = () => Number(process.hrtime.bigint()) / 1e6;
  const mods = [...Machine.modules].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const rep = mods.map((m) => ({ name: m.name, file: fileOf.get(m), initMs: 0, stepMs: 0, drawMs: 0, errors: 0, firstError: null, nonFinite: null }));
  const api = { audio: () => null, rand: seeded(7), t: () => sandbox.performance.now() / 1000 };
  mods.forEach((m, k) => {
    const t0 = now();
    try { if (m.init) m.init(api); } catch (e) { rep[k].errors++; rep[k].firstError = rep[k].firstError || `init: ${e.message}`; }
    rep[k].initMs = now() - t0;
  });
  let last = null;
  const ctx = fakeCtx();
  for (let tick = 1; tick <= ticks; tick++) {
    let signal = last ? { ...last, beat: false } : { level: 0.5, beat: false, bits: [], text: '' };
    mods.forEach((m, k) => {
      const t0 = now();
      try {
        const out = m.step(tick / 20, signal);
        if (out && typeof out === 'object') {
          signal = out;
          if (!rep[k].nonFinite) for (const [key, v] of Object.entries(out)) if (typeof v === 'number' && !Number.isFinite(v)) { rep[k].nonFinite = `${key} = ${v} at tick ${tick}`; break; }
        }
      } catch (e) { rep[k].errors++; rep[k].firstError = rep[k].firstError || `step: ${e.message}`; }
      rep[k].stepMs = Math.max(rep[k].stepMs, now() - t0);
      if (m.draw && tick % 5 === 0) {
        const d0 = now();
        try { m.draw(ctx, 300, 150); } catch (e) { rep[k].errors++; rep[k].firstError = rep[k].firstError || `draw: ${e.message}`; }
        rep[k].drawMs = Math.max(rep[k].drawMs, now() - d0);
      }
    });
    last = signal;
  }
  return { world, loadErrors, modules: rep };
}

// all worlds, each in its own process so a hang cannot stop the check
function check(dir, opts = {}) {
  const ticks = opts.ticks ?? 200;
  const results = {};
  for (const world of WORLDS) {
    const args = [__filename, '--child', world, dir, String(ticks)];
    if (opts.only) args.push(opts.only);
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: opts.timeoutMs ?? 60000, maxBuffer: 1 << 24 });
    if (r.error || r.status !== 0) results[world] = { hung: true, why: r.error ? (r.error.code === 'ETIMEDOUT' ? `still running after ${(opts.timeoutMs ?? 60000) / 1000} s` : String(r.error.message)) : (r.stderr || '').split('\n').slice(-3).join(' ') };
    else results[world] = JSON.parse(r.stdout);
  }
  const findings = [];
  const realErr = new Map((results.real.modules || []).map((m) => [m.name, m.errors]));
  for (const world of WORLDS) {
    const r = results[world];
    if (r.hung) { findings.push({ world, module: opts.only || '(the whole chain)', what: `hung: ${r.why}` }); continue; }
    for (const [f, e] of Object.entries(r.loadErrors)) findings.push({ world, module: f, what: `failed to load: ${e}` });
    for (const m of r.modules) {
      const who = `${m.name} (${m.file})`;
      if (m.initMs > BUDGET_MS) findings.push({ world, module: who, what: `init took ${Math.round(m.initMs)} ms` });
      if (m.stepMs > BUDGET_MS) findings.push({ world, module: who, what: `slowest step ${Math.round(m.stepMs)} ms` });
      if (m.drawMs > BUDGET_MS) findings.push({ world, module: who, what: `slowest draw ${Math.round(m.drawMs)} ms` });
      if (m.errors && (world === 'real' || !realErr.get(m.name))) findings.push({ world, module: who, what: `${m.errors} errors, first: ${m.firstError}` });
      if (m.nonFinite) findings.push({ world, module: who, what: `output not a finite number: ${m.nonFinite}` });
    }
  }
  return { findings, results };
}

module.exports = { check, playWorld, WORLDS, BUDGET_MS };

if (require.main === module) {
  const argv = process.argv.slice(2);
  if (argv[0] === '--child') {
    const [, world, dir, ticks, only] = argv;
    process.stdout.write(JSON.stringify(playWorld(world, dir, Number(ticks), only)));
    process.exit(0);
  }
  const dir = path.resolve(argv.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) || path.join(__dirname, '..', '..', 'machine'));
  const ti = argv.indexOf('--ticks');
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) { console.error(`could not run: ${dir} is not a folder`); process.exit(2); }
  process.on('uncaughtException', (e) => { console.error(`could not run: ${e.message}`); process.exit(2); });
  const hasModules = fs.existsSync(dir) && fs.statSync(dir).isDirectory() && fs.readdirSync(dir).some((f) => f.endsWith('.js') && !SKIP.has(f) && !f.endsWith('.test.js') && /Machine\.register\s*\(/.test(fs.readFileSync(path.join(dir, f), 'utf8')));
  if (!hasModules) { console.log(`not applicable: no Machine.register modules in ${path.basename(dir)}/`); process.exit(0); }
  const { findings, results } = check(dir, { ticks: ti >= 0 ? Number(argv[ti + 1]) : 200 });
  if (argv.includes('--json')) { console.log(JSON.stringify({ findings, results }, null, 1)); process.exit(findings.length ? 1 : 0); }
  console.log(`strange worlds for ${path.basename(dir)}/: ${WORLDS.join(', ')} (budget ${BUDGET_MS} ms per init, step or draw)`);
  for (const world of WORLDS) {
    const r = results[world];
    if (r.hung) { console.log(`  ${world}: HUNG (${r.why})`); continue; }
    const slow = [...r.modules].sort((a, b) => Math.max(b.initMs, b.stepMs, b.drawMs) - Math.max(a.initMs, a.stepMs, a.drawMs))[0];
    console.log(`  ${world}: ${r.modules.length} modules; slowest ${slow ? `${slow.name} (init ${Math.round(slow.initMs)}, step ${Math.round(slow.stepMs)}, draw ${Math.round(slow.drawMs)} ms)` : '-'}`);
  }
  if (!findings.length) console.log('no findings');
  for (const f of findings) console.log(`FINDING [${f.world}] ${f.module}: ${f.what}`);
  process.exit(findings.length ? 1 : 0);
}
