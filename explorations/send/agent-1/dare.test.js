'use strict';
const test = require('node:test');
const assert = require('node:assert');
const D = require('./dare.js');

test('the link round-trips names and score, and only through the #', () => {
  const h = D.write({ forName: 'Sam', fromName: 'Alex', score: 7 });
  assert.strictEqual(h, '#for=Sam&from=Alex&score=7');
  assert.deepStrictEqual(D.read(h), { forName: 'Sam', fromName: 'Alex', score: 7 });
});
test('the headline uses what the link gives, and nothing else', () => {
  assert.strictEqual(D.headline(D.read('')), 'Can you fool this program?');
  assert.strictEqual(D.headline(D.read('#for=Sam')), 'Sam, can you fool this program?');
  assert.strictEqual(D.headline(D.read('#for=Sam&from=Alex')), "Sam, Alex bets you can't fool this program.");
  assert.strictEqual(D.headline(D.read('#from=Alex&score=7')), 'Alex fooled this program 7 times out of 20. Can you beat that?');
});
test('a hostile or broken link cannot inject markup or a silly score', () => {
  const r = D.read('#for=%3Cimg%20src%3Dx%3E&score=999');
  assert.ok(!/[<>]/.test(r.forName));
  assert.strictEqual(r.score, null);
  assert.ok(D.read('#for=' + 'a'.repeat(200)).forName.length <= 30);
  assert.strictEqual(D.read('#for=Sam').score, null, 'a missing score is not a score of 0');
  assert.strictEqual(D.read('#score=0').score, 0);
  assert.strictEqual(D.headline(D.read('#from=Alex&score=1')), 'Alex fooled this program 1 time out of 20. Can you beat that?');
});
