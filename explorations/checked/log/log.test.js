// Planted tampering the verifier must catch. Run: node --test checked/log/
// Every test works on copies in checked/log/test/.work/ (removed afterwards);
// the real log.jsonl is never touched.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('./log.js');
const { verify } = require('./verify.js');

const WORK = path.join(__dirname, 'test', '.work');

function fresh(name) {
  const dir = path.join(WORK, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(path.join(dir, 'files'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'files', 'analysis.js'), 'console.log("the analysis, version 1");\n');
  const log = path.join(dir, 'log.jsonl');
  const add = (kind, author, text, extra = {}) => L.append(log, { kind, author, text, root: dir, time: `2026-12-22T22:0${L.read(log).length}:00.000Z`, ...extra });
  add('note', 'agent-5', 'The log starts.');
  add('register', 'agent-1', 'Pre-registration of the pilot.', { files: ['files/analysis.js'], reviewer: 'agent-10' });
  add('approval', 'owner', 'Protocol approved by the responsible researcher.');
  add('gate', 'agent-10', 'Analysis gate: planted effect found, null within limits.');
  return { dir, log, add, lines: () => fs.readFileSync(log, 'utf8').trim().split('\n'), write: (ls) => fs.writeFileSync(log, ls.join('\n') + '\n') };
}
const run = (t, extra = {}) => verify(t.log, { root: t.dir, ...extra });

test.after(() => fs.rmSync(WORK, { recursive: true, force: true }));

test('a clean chain verifies, files included', () => {
  const t = fresh('clean');
  const r = run(t, { files: true, anchors: path.join(t.dir, 'anchors') });
  assert.deepStrictEqual(r.problems, []);
  assert.strictEqual(r.entries, 4);
});

test('catches an edited entry', () => {
  const t = fresh('edit');
  const ls = t.lines();
  ls[2] = ls[2].replace('approved', 'APPROVED (quietly changed)');
  t.write(ls);
  assert.match(run(t).problems.join('\n'), /entry 2: hash does not match its contents/);
});

test('catches a removed entry', () => {
  const t = fresh('remove');
  const ls = t.lines();
  ls.splice(1, 1);
  t.write(ls);
  const p = run(t).problems.join('\n');
  assert.match(p, /seq is 2, expected 1/);
  assert.match(p, /does not point at the entry before it/);
});

test('catches reordered entries', () => {
  const t = fresh('reorder');
  const ls = t.lines();
  [ls[1], ls[2]] = [ls[2], ls[1]];
  t.write(ls);
  assert.ok(run(t).problems.length >= 2);
});

test('a chain rewritten from scratch passes alone, but not against a saved head', () => {
  const t = fresh('rewrite');
  const anchors = path.join(t.dir, 'anchors');
  L.anchor(t.log, anchors); // the head was "published" before the rewrite
  // rewrite history: change entry 1 and recompute every hash after it
  const es = t.lines().map((l) => JSON.parse(l));
  es[1].text = 'Pre-registration of the pilot (a different hypothesis).';
  let prev = L.GENESIS;
  for (const e of es) { e.prev = prev; e.hash = L.hashOf(e); prev = e.hash; }
  t.write(es.map((e) => JSON.stringify(e)));
  assert.deepStrictEqual(run(t).problems, [], 'internally consistent: the chain alone cannot tell');
  assert.match(run(t, { anchors }).problems.join('\n'), /not on this chain \(history was rewritten\)/);
});

test('catches a cut-off tail, through the saved head', () => {
  const t = fresh('truncate');
  const anchors = path.join(t.dir, 'anchors');
  L.anchor(t.log, anchors);
  t.write(t.lines().slice(0, 2));
  assert.deepStrictEqual(run(t).problems, []);
  assert.match(run(t, { anchors }).problems.join('\n'), /saved head #3 is not on this chain/);
});

test('refuses and catches visitor data: no field outside the schema', () => {
  const t = fresh('visitor');
  const es = t.lines().map((l) => JSON.parse(l));
  es[3].ip = '203.0.113.7'; // a planted field the log must never hold
  t.write(es.map((e) => JSON.stringify(e)));
  assert.match(run(t).problems.join('\n'), /fields outside the schema: ip/);
  assert.throws(() => t.add('visit', 'agent-5', 'a session'), /unknown kind/);
});

test('catches an analysis script changed without a new entry, and accepts a registered change', () => {
  const t = fresh('files');
  fs.writeFileSync(path.join(t.dir, 'files', 'analysis.js'), 'console.log("the analysis, quietly tuned");\n');
  assert.match(run(t, { files: true }).problems.join('\n'), /files\/analysis\.js: changed since it was last registered/);
  t.add('register', 'agent-1', 'Analysis changed before any data: reason logged here.', { files: ['files/analysis.js'], reviewer: 'agent-10' });
  assert.deepStrictEqual(run(t, { files: true }).problems, []);
});

test('an author cannot review their own entry', () => {
  const t = fresh('selfreview');
  assert.throws(() => t.add('gate', 'agent-8', 'Release gate passed.', { reviewer: 'agent-8' }), /cannot review their own/);
  const es = t.lines().map((l) => JSON.parse(l));
  es[1].reviewer = 'agent-1';
  es[1].hash = L.hashOf(es[1]);
  // re-chain so that only the self-review is wrong
  let prev = L.GENESIS;
  for (const e of es) { e.prev = prev; e.hash = L.hashOf(e); prev = e.hash; }
  t.write(es.map((e) => JSON.stringify(e)));
  assert.match(run(t).problems.join('\n'), /reviewed by its own author/);
});

test('every field is covered by the hash: time, reviewer and a file digest', () => {
  for (const [name, tamper] of [
    ['time', (e) => { e.time = '2026-12-22T21:00:00.000Z'; }],
    ['reviewer', (e) => { e.reviewer = 'agent-9'; }],
    ['digest', (e) => { e.files[0].sha256 = 'f'.repeat(64); }],
  ]) {
    const t = fresh('field-' + name);
    const es = t.lines().map((l) => JSON.parse(l));
    tamper(es[1]);
    t.write(es.map((e) => JSON.stringify(e)));
    assert.match(run(t).problems.join('\n'), /entry 1: hash does not match its contents/, name);
  }
});

test('a malformed line or a missing registered file is reported, not ignored', () => {
  const t = fresh('malformed');
  fs.appendFileSync(t.log, '{not json\n');
  assert.match(run(t).problems.join('\n'), /line 5: not JSON/);
  const u = fresh('missing');
  fs.rmSync(path.join(u.dir, 'files', 'analysis.js'));
  assert.match(run(u, { files: true }).problems.join('\n'), /registered but missing/);
});
