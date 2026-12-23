'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./sound.js');

// a made-up run: one loop ticking every microsecond, 2,000 times
const flat = Array.from({ length: 2000 }, (_, i) => ({ kind: 'tick', t: i * 1e-6, loop: 1, level: 0 }));
// a nested one: outer tick every 12 µs, then 10 inner ticks 1 µs apart
const nested = [];
for (let o = 0; o < 300; o++) {
  nested.push({ kind: 'tick', t: o * 12e-6, loop: 1, level: 0 });
  for (let k = 0; k < 10; k++) nested.push({ kind: 'tick', t: o * 12e-6 + (k + 1) * 1e-6, loop: 2, level: 1 });
}

test('loopStats finds each loop\'s real rate and where it crosses into pitch', () => {
  const [s] = S.loopStats(flat);
  assert.ok(Math.abs(s.hz - 1e6) < 1);
  assert.ok(Math.abs(s.crossAt - 50000) < 1);
  const [outer, inner] = S.loopStats(nested);
  assert.ok(Math.abs(outer.hz - 1e6 / 12) < 1, `outer ${outer.hz}`);
  assert.ok(Math.abs(inner.hz - 1e6) < 1);
});

test('heard: the same loop is a note at one slow-down and a rhythm at another', () => {
  assert.equal(S.heard(1e6, 10000).as, 'note'); // 100 Hz
  assert.equal(S.heard(1e6, 1e6).as, 'rhythm'); // 1 a second
  assert.equal(S.noteName(440), 'A4');
});

test('a listener-like detector hears the click train at the rate the trace says (the sound is honest)', () => {
  const buf = S.render(flat, 10000, { seconds: 1 }); // 1 µs → 10 ms: 100 Hz
  const r = S.dominantRate(buf);
  assert.ok(Math.abs(r - 100) < 3, `heard ${r}`);
  // nested at slow-down 10,000: inner clicks 100 Hz, outer pattern repeats every 120 ms
  const nb = S.render(nested, 10000, { seconds: 2 });
  const rn = S.dominantRate(nb, S.RATE, 2, 2000);
  assert.ok(Math.abs(rn - 100) < 4 || Math.abs(rn - 1e6 / 12 / 10000) < 0.5, `nested ${rn}`);
});

test('planted: a train with a wrong slow-down is caught by the detector', () => {
  const buf = S.render(flat, 20000, { seconds: 1 }); // really 50 Hz
  assert.ok(Math.abs(S.dominantRate(buf) - 100) > 20);
});

test('passes: a loop whose body gets shorter each time plays a rising line (bubble sort), a steady one a single note', () => {
  global.window = {};
  require('./traces.js');
  const T = global.window.TRACES.programs;
  const outer = (name) => S.loopStats(T[name].events).find((l) => l.level === 0).loop;
  const b = S.passes(T.bubble.events, outer('bubble'));
  for (let i = 1; i < b.length; i++) assert.ok(b[i] > b[i - 1], `bubble pass ${i}`);
  assert.ok(Math.log2(b.at(-1) / b[0]) > 2.5, 'about three octaves');
  const n = S.passes(T.nested.events, outer('nested'));
  assert.ok(Math.max(...n) / Math.min(...n) < 1.01, 'nested: one steady note');
  // mandelbrot: the points inside the set are the lowest, all alike
  const m = S.passes(T.mandelbrot.events, outer('mandelbrot'));
  const low = Math.min(...m);
  assert.ok(m.filter((x) => x < low * 1.01).length >= 10);
});

test('jitter: the measured roughness, a spread of about 4 semitones from 10th to 90th percentile, order kept', () => {
  const j = S.jitter(flat, 1.5);
  const st = [];
  for (let i = 1; i < j.length; i++) { assert.ok(j[i].t > j[i - 1].t); st.push(12 * Math.log2((j[i].t - j[i - 1].t) / 1e-6)); }
  st.sort((a, b) => a - b);
  const spread = st[Math.floor(st.length * 0.9)] - st[Math.floor(st.length * 0.1)];
  assert.ok(spread > 3 && spread < 4.8, `spread ${spread}`);
  assert.ok(Math.abs(st[Math.floor(st.length / 2)]) < 0.3, 'centred on the model');
  assert.equal(S.jitter(flat, 0)[1999].t, flat[1999].t);
});

test('the recorded cold start, slowed 100 times, begins as a rhythm and ends as a note', () => {
  global.window = global.window || {};
  require('./recordings.js');
  const g = global.window.RECORDINGS.cold.firstRunGapsNs;
  const ev = S.gapsToEvents(g);
  assert.equal(ev.length, g.length + 1);
  const p = S.passes(ev, 0);
  assert.equal(S.heard(p[0], 100).as, 'rhythm');
  assert.equal(S.heard(p.at(-1), 100).as, 'note');
});
