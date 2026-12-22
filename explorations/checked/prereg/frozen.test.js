// The frozen box must catch every planted way of peeking or re-deciding:
// a result shown before n, later data changing a frozen result, sessions or the
// analysis edited after freezing, a result past the end date, and an
// unapproved or invalid pre-registration. Simulated sessions only.
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { box } = require('./frozen.js');

const dir = path.join(__dirname, 'examples', 'picnic');
const prereg = JSON.parse(fs.readFileSync(path.join(dir, 'prereg.json'), 'utf8'));
const WORK = path.join(__dirname, '.work-frozen');
const kinds = ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident'];
function sessions(n, pCorrect, seed = 3) {
  let a = seed;
  const r = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: n }, () => {
    const kind = kinds[Math.floor(r() * 6)];
    const guess = r() < pCorrect ? kind : kinds[(kinds.indexOf(kind) + 1 + Math.floor(r() * 5)) % 6];
    return { forecasterKind: kind, guess, daysPlayed: r() < 0.1 ? 12 : 30, secondsTotal: 60 + Math.floor(r() * 200), canaryCorrect: true, inputMode: 'mouse', score: 30, day: '2027-01-01' };
  });
}
const fresh = () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  return path.join(WORK, 'frozen.json');
};
const run = (s, o = {}) => box(o.prereg || prereg, s, { baseDir: dir, frozenPath: o.frozenPath, today: o.today || '2027-01-15', rehearsal: o.rehearsal ?? true });
test.after(() => fs.rmSync(WORK, { recursive: true, force: true }));

test('before n, the box shows only k of n: no share, no p-value', () => {
  const fp = fresh();
  const out = run(sessions(40, 0.45), { frozenPath: fp });
  assert.ok(out.open);
  assert.match(out.line, /of 66 complete sessions; no result is shown/);
  assert.doesNotMatch(out.line, /p =|%/);
  assert.ok(!fs.existsSync(fp), 'nothing is frozen before n');
});

test('at n the result is frozen on exactly n analysed sessions, and later sessions never change it', () => {
  const fp = fresh();
  const s = sessions(120, 0.45);
  const first = run(s.slice(0, 90), { frozenPath: fp });
  assert.ok(first.frozen);
  assert.strictEqual(first.frozen.result.primary.n, 66);
  assert.match(first.line, /^REHEARSAL/);
  // more sessions arrive, with no effect at all: the frozen line is unchanged
  const later = run([...s.slice(0, 90), ...sessions(200, 0, 9)], { frozenPath: fp });
  assert.strictEqual(later.frozen.line, first.frozen.line);
  assert.match(later.line, /later session\(s\) not used/);
});

test('planted: a session inside the frozen prefix edited afterwards is refused', () => {
  const fp = fresh();
  const s = sessions(100, 0.45);
  run(s, { frozenPath: fp });
  const t = JSON.parse(JSON.stringify(s));
  t[3].guess = t[3].forecasterKind === 'honest' ? 'fuzzy' : 'honest';
  assert.match(run(t, { frozenPath: fp }).refused, /sessions before the stopping point have changed/);
  assert.match(run(s.slice(0, 10), { frozenPath: fp }).refused, /have changed/, 'and so is a prefix with sessions removed');
});

test('planted: the analysis script changed after freezing is refused', () => {
  const fp = fresh();
  const s = sessions(100, 0.45);
  run(s, { frozenPath: fp });
  const f = JSON.parse(fs.readFileSync(fp, 'utf8'));
  f.analysisHash = '0'.repeat(64);
  fs.writeFileSync(fp, JSON.stringify(f));
  assert.match(run(s, { frozenPath: fp }).refused, /analysis script has changed/);
});

test('planted: past the end date with fewer than n, the box says inconclusive and reports no test', () => {
  const fp = fresh();
  const out = run(sessions(30, 0.9), { frozenPath: fp, today: '2027-04-01' });
  assert.match(out.line, /Inconclusive/);
  assert.doesNotMatch(out.line, /p =/);
  assert.strictEqual(out.frozen.result.inconclusive, true);
});

test('planted: an unapproved pre-registration outside a rehearsal, and an invalid one, are refused', () => {
  assert.match(run(sessions(100, 0.45), { frozenPath: fresh(), rehearsal: false }).refused, /not approved/);
  const bad = { ...prereg, stopping: { ...prereg.stopping, n: 30 } };
  assert.match(run(sessions(100, 0.45), { frozenPath: fresh(), prereg: bad }).refused, /does not validate/);
});

test('a null study freezes as not supported, not as a hunt for significance', () => {
  const out = run(sessions(100, 1 / 6, 11), { frozenPath: fresh() });
  assert.ok(out.frozen.result.primary.p >= 0.05, `p = ${out.frozen.result.primary.p}`);
  assert.match(out.line, /not supported/);
});
