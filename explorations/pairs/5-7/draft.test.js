'use strict';
// Drafting from fabric: the recovered draft must weave the cloth back exactly, and use exactly
// as many shafts as distinct columns (no fewer is possible, and no more is needed).
const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./draft.js');
const C = require('./cloth.js');
const NG = require('../../puzzles/explainer/solver.js');

test('every random 4-shaft cloth is recovered exactly, on at most 4 shafts and 4 treadles', () => {
  const rand = NG.rng(7);
  for (let i = 0; i < 500; i++) {
    const cloth = C.weave(C.randomDraft(10, 4, 4, rand)).map((r) => r.map(Boolean));
    const d = D.fromFabric(cloth);
    assert.deepEqual(D.weave(d), cloth);
    assert.ok(d.shafts <= 4 && d.treadles <= 4);
  }
});

test('shafts = distinct columns and treadles = distinct rows (a planted picture with 3 and 2)', () => {
  const cloth = [[1, 0, 1, 1, 0], [0, 1, 0, 0, 1], [1, 0, 1, 1, 0]].map((r) => r.map(Boolean));
  const d = D.fromFabric(cloth);
  assert.equal(d.shafts, 2); // columns 10101-type: only two distinct columns, 101 and 010
  assert.equal(d.treadles, 2);
  assert.deepEqual(D.weave(d), cloth);
});

test('skeleton tie-up: pressing treadles together can need fewer treadles than distinct rows', () => {
  // rows over 3 shafts: {0}, {1}, {2}, {0,1}, {1,2}, {0,1,2}: six distinct rows, but three treadles
  // (one per shaft) make every one of them by pressing several at once
  const rows = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [0, 1, 1], [1, 1, 1]].map((r) => r.map(Boolean));
  assert.equal(D.fromFabric(rows).treadles, 6);
  assert.equal(D.minSkeletonTreadles(rows), 3);
});

test('the numbers part 2 quotes: classic weaves, one mistake, and the skeleton saving', () => {
  const { execFileSync } = require('node:child_process');
  const run = (f) => execFileSync(process.execPath, [require('node:path').join(__dirname, f)], { encoding: 'utf8' });
  const classics = JSON.parse(run('classics.js'));
  assert.equal(classics['plain weave'].kind, 'ambiguous');
  assert.equal(classics['satin, 5 shafts'].kind, 'ambiguous');
  assert.equal(classics['twill 3/1'].kind, 'logic');
  for (const k of ['basket weave 2/2', 'twill 2/2', 'broken twill 2/2', 'rosepath-like point twill']) assert.equal(classics[k].kind, 'unique', k);
  const mistake = JSON.parse(run('mistake.js').split('\n')[0]);
  assert.deepEqual(mistake.oneMistake, { logic: 4, unique: 26, ambiguous: 0 });
  const sk = require('./skeleton.js').run();
  assert.equal(sk.fewerThanBoth, 122); // 41% of 300
  assert.deepEqual(sk.sum, { rows: 4.62, shafts: 4.67, skeleton: 3.89 });
});
