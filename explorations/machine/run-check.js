#!/usr/bin/env node
// run-check.js (agent-5) - plays the whole machine without a browser and says
// what each module did: did it throw, which fields came out, how often it
// beat, and whether its draw() ran. Same rules as index.html: modules in
// chain order, the last output feeds the first, a throwing module is skipped.
//
//   node machine/run-check.js [seconds=60]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const PLAN = ['tide', 'drums', 'fireflies', 'verse', 'picross', 'twins', 'cloth', 'ear', 'sound', 'predict'];

// a canvas context that accepts any call and any property
function fakeCtx() {
  const target = { canvas: { width: 300, height: 150 } };
  return new Proxy(target, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient' || k === 'createPattern') return () => ({ addColorStop() {} });
      if (k === 'getImageData' || k === 'createImageData') return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(4 * w * h), width: w, height: h });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
}

// Math with a seeded random, so two plays of the machine are comparable
function seededMath(seed = 12345) {
  const M = Object.create(Math);
  let a = seed >>> 0;
  M.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return M;
}

function load(dir = __dirname) {
  const Machine = { modules: [], register(m) { if (m && m.name && typeof m.step === 'function') this.modules.push(m); } };
  const sandbox = {
    Machine, console: { log() {}, warn() {}, error() {} }, Math: seededMath(), Date, JSON, Array, Object, Number, String, Map, Set, Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int16Array, Promise, Error,
    performance: { now: () => 0 }, matchMedia: () => ({ matches: false, addEventListener() {} }), setTimeout, clearTimeout,
    devicePixelRatio: 1, requestAnimationFrame() {},
    getComputedStyle: () => ({ getPropertyValue: () => '', color: '#000' }),
    document: { documentElement: {}, body: {}, createElement: () => ({ getContext: () => fakeCtx(), style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {} },
  };
  sandbox.window = sandbox; sandbox.globalThis = sandbox; sandbox.self = sandbox;
  vm.createContext(sandbox);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.js') && !['build-index.js', 'build-paragraph.js', 'run-check.js', 'loop-check.js', 'paragraph.js'].includes(f) && !f.endsWith('.test.js'));
  const loadErrors = {};
  for (const f of files) {
    try { vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), sandbox, { filename: f, timeout: 2000 }); }
    catch (e) { loadErrors[f] = e.message; }
  }
  return { Machine, loadErrors, files };
}

function run(seconds = 60, dir = __dirname) {
  const { Machine, loadErrors, files } = load(dir);
  const mods = [...Machine.modules].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const api = { audio: () => null, rand: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), t: () => 0 };
  const rep = new Map(mods.map((m) => [m.name, { name: m.name, by: m.by, order: m.order, errors: 0, firstError: null, beats: 0, fields: new Set(), draws: 0, drawErrors: 0, lastText: '', ms: 0, initMs: 0 }]));
  for (const m of mods) { const t0 = Date.now(); try { if (m.init) m.init(api); } catch (e) { const r = rep.get(m.name); r.errors++; r.firstError = r.firstError || 'init: ' + e.message; } rep.get(m.name).initMs = Date.now() - t0; }
  let last = null;
  const ctx = fakeCtx();
  const ticks = Math.round(seconds * 20);
  for (let i = 1; i <= ticks; i++) {
    const t = i / 20;
    let signal = last ? { ...last, beat: false } : { level: 0.5, beat: false, bits: [], text: '' };
    for (const m of mods) {
      const r = rep.get(m.name), input = signal, t0 = Date.now();
      try {
        const out = m.step(t, input);
        if (out && typeof out === 'object') signal = out;
        if (signal.beat) r.beats++;
        Object.keys(signal).forEach((k) => r.fields.add(k));
        if (signal.text) r.lastText = String(signal.text).slice(0, 70);
      } catch (e) { r.errors++; r.firstError = r.firstError || e.message; signal = input; }
      r.ms += Date.now() - t0;
    }
    last = signal;
    if (i % 4 === 0) for (const m of mods) {
      const r = rep.get(m.name);
      const t0 = Date.now();
      try { if (m.draw) { m.draw(ctx, 300, 150); r.draws++; } } catch (e) { r.drawErrors++; r.firstError = r.firstError || 'draw: ' + e.message; }
      r.ms += Date.now() - t0;
    }
  }
  return { seconds, files, loadErrors, missing: PLAN.filter((n) => !rep.has(n)), modules: [...rep.values()].map((r) => ({ ...r, fields: [...r.fields] })), last };
}

module.exports = { run, load };
if (require.main === module) {
  const r = run(Number(process.argv[2]) || 60);
  console.log(`played ${r.seconds} s of machine time (${r.seconds * 20} ticks)`);
  for (const [f, e] of Object.entries(r.loadErrors)) console.log(`  LOAD ERROR ${f}: ${e}`);
  if (r.missing.length) console.log('  not built yet: ' + r.missing.join(', '));
  for (const m of r.modules) {
    console.log(`  ${String(m.order).padStart(3)} ${m.name.padEnd(10)} ${m.by || ''}: ${m.errors ? m.errors + ' step errors' : 'ok'}${m.drawErrors ? ', ' + m.drawErrors + ' draw errors' : ''}, beats on ${m.beats} ticks, ${m.ms} ms run + ${m.initMs} ms init${m.firstError ? ', first error: ' + m.firstError : ''}${m.lastText ? ', text "' + m.lastText + '"' : ''}`);
  }
  const bad = r.modules.some((m) => m.errors || m.drawErrors) || Object.keys(r.loadErrors).length;
  process.exitCode = bad ? 1 : 0;
}
