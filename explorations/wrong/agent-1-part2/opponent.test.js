'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { table } = require('./opponent.js');
const row = (K) => table.find((r) => r.K === K);
test('each predictor scores 0% on its own opponent', () => { for (const r of table) assert.strictEqual(r.read[r.K], 0); });
test('small predictors have simple opponents that bigger predictors read almost perfectly', () => {
  assert.ok(row(1).deflate > 0.99 && row(1).read[12] > 0.99);
  assert.ok(row(3).read[12] > 0.9);
});
test('big predictors have opponents deflate cannot shrink, yet a smaller predictor read backwards gets them', () => {
  assert.ok(row(12).deflate < 0.01 && row(8).deflate < 0.01);
  assert.ok(1 - row(12).read[5] > 0.85, `memory 5 inverted on memory 12's opponent: ${1 - row(12).read[5]}`);
});

test('the council (memories 1 to 12, each also read backwards) has an opponent every member reads at chance', () => {
  const { reads, deflate } = require('./council.js');
  for (const [k, s] of reads) assert.ok(Math.abs(s - 0.5) < 0.012, `memory ${k}: ${s}`); // 95% band for 20,000 coin flips is about ±0.7 points
  assert.ok(deflate < 0.01);
});

test('too fair: councils covering every reader hold them closer to 50% than almost any coin batch; councils missing readers are read by the outsiders', () => {
  const { councils } = require('./toofair.js');
  for (const i of [0, 1, 4]) assert.ok(councils[i] < 0.0005, `council ${i}: ${councils[i]}`);
  for (const i of [2, 3]) assert.ok(councils[i] > 0.02, `council ${i}: ${councils[i]}`);
});
