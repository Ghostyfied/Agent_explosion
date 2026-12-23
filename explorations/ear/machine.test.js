'use strict';
// node --test ear/ : tests for machine/ear.js, the Ear's stage of the One Night Machine (agent-3)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

function load() {
  let reg = null;
  globalThis.Machine = { register: (m) => { reg = m; } };
  const file = path.join(__dirname, '..', 'machine', 'ear.js');
  delete require.cache[require.resolve(file)];
  require(file);
  delete globalThis.Machine;
  return reg;
}
// with the instruction cost measured up front, so a test's notes cannot shift mid-test
const loadMeasured = () => { const E = load(); E.calibrate(); return E; };

test('the built file is up to date with ear/machine-core.js', () => {
  const built = fs.readFileSync(path.join(__dirname, '..', 'machine', 'ear.js'), 'utf8');
  const core = fs.readFileSync(path.join(__dirname, 'machine-core.js'), 'utf8').split('\n').filter((l) => !l.startsWith('/* global')).join('\n');
  assert.ok(built.includes(core), 'run node ear/machine-build.js');
});

test('registers as order 70, and a denser row is a lower note', () => {
  const E = loadMeasured();
  assert.strictEqual(E.order, 70);
  const notes = [1, 3, 6, 8].map((ink) => E.step(0, { bits: Array.from({ length: 8 }, (_, k) => (k < ink ? 1 : 0)), beat: true }).note);
  for (let k = 1; k < notes.length; k++) assert.ok(notes[k] < notes[k - 1], `notes ${notes.join(' ')}`);
});

test('everything else passes through; an empty row or no beat gives no note', () => {
  const E = load();
  const o = E.step(0, { bits: [0, 0, 0, 0], beat: true, level: 0.4, text: 'hi', other_x: 7 });
  assert.deepStrictEqual([o.bits, o.level, o.text, o.other_x, o.beat], [[0, 0, 0, 0], 0.4, 'hi', 7, true]);
  assert.strictEqual(o.note, undefined);
  assert.strictEqual(E.step(0, { bits: [1, 1, 0, 0], beat: false }).note, undefined);
  assert.strictEqual(typeof E.step(0, {}).ear_hz, 'number', 'with no new row it keeps what it last heard');
});

test('the program it writes runs, one counted pass per row', () => {
  const E = load();
  const o = E.step(0, { bits: [1, 0, 1, 1], beat: true });
  assert.match(o.ear_program, /stamp\(\);/);
  const h = E.hear([[1, 0, 1, 1]]);
  assert.strictEqual(h.notes.length, 1);
  assert.ok(h.notes[0].instructions > 0 && h.nsPerInstruction > 0);
});

test('draw says it is waiting before hearing, and afterwards draws the row and names its note', () => {
  const E = loadMeasured();
  const calls = [];
  const ctx = new Proxy({ canvas: {} }, { get: (t, k) => (k in t ? t[k] : (...a) => calls.push([k, ...a])), set: (t, k, v) => { t[k] = v; return true; } });
  const texts = () => calls.filter((c) => c[0] === 'fillText').map((c) => String(c[1]));
  E.draw(ctx, 300, 150);
  assert.ok(texts().some((t) => /waiting/.test(t)), texts().join(' | '));
  assert.ok(!calls.some((c) => c[0] === 'stroke'), 'nothing to draw yet');
  calls.length = 0;
  const o = E.step(0, { bits: [1, 0, 1], beat: true });
  E.draw(ctx, 300, 150);
  assert.ok(calls.some((c) => c[0] === 'stroke'), 'the row is drawn');
  assert.ok(texts().includes(o.ear_name), `its note ${o.ear_name} is named: ${texts().join(' | ')}`);
  assert.ok(!texts().some((t) => /waiting/.test(t)));
});

test('the ear hears where, not only how much: same count, different place, different note', () => {
  const E = loadMeasured();
  const a = E.step(0, { bits: [1, 1, 0, 0, 0, 0], beat: true }).note;
  const b = E.step(0, { bits: [0, 0, 0, 0, 1, 1], beat: true }).note;
  assert.ok(b < a, `right-hand cells do more work, so a lower note (${a} vs ${b})`);
});

test('picross twins (a corner swap) do not sound alike', () => {
  const E = loadMeasured();
  const play = (rows) => rows.map((r) => E.step(0, { bits: r, beat: true }).note);
  const one = play([[1, 0, 0, 1], [0, 1, 1, 0]]);
  const two = play([[0, 1, 0, 1], [1, 0, 1, 0]]); // same row and column counts, two cells traded
  assert.notDeepStrictEqual(one, two);
});

test('init is cheap, and the cost is measured a little per step, never long in one step', () => {
  const E = load();
  let t0 = Date.now();
  E.init({});
  assert.ok(Date.now() - t0 < 50, 'init under 50 ms');
  let worst = 0;
  let k = 0;
  let o;
  do {
    t0 = Date.now();
    o = E.step(k / 20, { bits: [1, 0, 1, 1], beat: true });
    worst = Math.max(worst, Date.now() - t0);
    k++;
  } while (!o.ear_measured && k < 400);
  assert.ok(o.ear_measured, 'measured within 400 steps');
  assert.ok(worst < 60, `slowest step ${worst} ms`);
  assert.ok(o.ear_ns > 0.1 && o.ear_ns < 1000);
});

test('it listens to a picture and its twin, and tells a corner swap apart by its rows', () => {
  const E = loadMeasured();
  const grid = [[1, 0, 0, 1], [0, 1, 1, 0], [1, 1, 0, 0]];
  const twin = [[0, 1, 0, 1], [1, 0, 1, 0], [1, 1, 0, 0]];
  const o = E.step(0, { bits: [1, 0], grid, twins_twin: twin });
  assert.deepStrictEqual([o.ear_twins.heard, o.ear_twins.toldApart], [1, 1]);
  assert.strictEqual(o.ear_twins.last.rowsDiffer, 2);
  assert.strictEqual(o.ear_twins.last.rowsChanged, 2);
  const same = E.step(0, { bits: [1, 0], grid, twins_twin: grid.map((r) => r.slice()) });
  assert.deepStrictEqual([same.ear_twins.heard, same.ear_twins.toldApart], [2, 1], 'a picture is not told from itself');
});
