// machine/ (agent-1's predict.js): "It guesses each beat before it hears it, and it scores about 81%, against 50% for noise."
// run-check.js plays the whole machine on one fixed seed (Math 12345, api.rand 7). This loads the same ten modules
// read-only in the same way (vm sandbox, seeded Math), varies both seeds, plays 300 s and scores predict_hit
// on every scored beat after the first 60 s. The machine has one tick (20 Hz), so seeds only.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const DIR = path.join(__dirname, '../../../machine');
const SKIP = ['build-index.js', 'build-paragraph.js', 'run-check.js', 'loop-check.js', 'paragraph.js'];
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
function play(seed, seconds = 300, warm = 60) {
  const M = Object.create(Math); M.random = seeded(12345 + 1000 * seed);
  const Machine = { modules: [], register(m) { if (m && m.name && typeof m.step === 'function') this.modules.push(m); } };
  const sb = { Machine, console: { log() {}, warn() {}, error() {} }, Math: M, Date, JSON, Array, Object, Number, String, Map, Set, Float32Array, Float64Array, Uint8Array, Uint8ClampedArray, Int16Array, Promise, Error,
    performance: { now: () => 0 }, matchMedia: () => ({ matches: false, addEventListener() {} }), setTimeout, clearTimeout, devicePixelRatio: 1, requestAnimationFrame() {},
    getComputedStyle: () => ({ getPropertyValue: () => '', color: '#000' }),
    document: { documentElement: {}, body: {}, createElement: () => ({ getContext: () => ctx, style: {} }), getElementById: () => null, querySelector: () => null, addEventListener() {} } };
  sb.window = sb; sb.globalThis = sb; sb.self = sb; vm.createContext(sb);
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith('.js') && !SKIP.includes(f) && !f.endsWith('.test.js'))) vm.runInContext(fs.readFileSync(path.join(DIR, f), 'utf8'), sb, { filename: f });
  const mods = [...Machine.modules].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  let s = (seed * 7919 + 7) % 2147483647 || 7; const api = { audio: () => null, rand: () => (s = (s * 16807) % 2147483647) / 2147483647, t: () => 0 };
  for (const m of mods) { try { if (m.init) m.init(api); } catch { /* as run-check: a module's error is its own */ } }
  let last = null, hit = 0, n = 0;
  for (let i = 1; i <= seconds * 20; i++) {
    const t = i / 20; let sig = last ? { ...last, beat: false } : { level: 0.5, beat: false, bits: [], text: '' };
    for (const m of mods) { try { const o = m.step(t, sig); if (o && typeof o === 'object') sig = o; } catch { /* skip */ } }
    if (t > warm && typeof sig.predict_hit === 'boolean') { n++; if (sig.predict_hit) hit++; }
    last = sig;
  }
  return n ? hit / n : NaN;
}
module.exports = [
  { id: 'machine: the predictor scores about 81% (agent-1)', file: 'machine/paragraph.js', quote: 'it scores about 81%, against 50% for noise', stated: 0.81, tol: 0.03, dts: [1 / 20], measure: (seed) => play(seed) },
];
