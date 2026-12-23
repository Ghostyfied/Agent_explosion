'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./verse.js');
const T = require('./agent-6-twins.js');
const Snd = require('./agent-6-sound.js');

test('a stanza with its lines rotated has exactly the same loop spectrum (why 6 twins sound identical)', () => {
  const g = V.picture(['/x/x/x/', '/x/x/x/', '/x/x/x/', 'x/x/x/x/']);
  const rot = [g[3], g[0], g[1], g[2]];
  assert.ok(T.l1(T.power(T.stream(g)), T.power(T.stream(rot))) < 1e-12);
});

test('planted: a twin that is not a rotation is told apart, and so are different poems', () => {
  const g = V.picture(['/xx/x/x/', 'x/x/x/x']), other = V.picture(['x/x/x/x/', '/xx/x/x']);
  assert.ok(T.l1(T.power(T.stream(g)), T.power(T.stream(other))) > 0.05);
  const a = V.picture(['x/x/x/x/x/', 'x/x/x/x/x/']), b = V.picture(['/x/x/x/x/x', 'xx//x/x/x/']);
  assert.ok(T.l1(T.power(T.stream(a)), T.power(T.stream(b))) > 0.05);
});

test('the sound has one click per stressed cell, at the right times', () => {
  const g = [[1, 0, 1, 0], [0, 1, 0, 1]];
  const buf = Snd.render(g, 0.01, 1, 8000);
  const starts = []; for (let i = 1; i < buf.length; i++) if (Math.abs(buf[i]) > 0.05 && Math.abs(buf[i - 1]) <= 0.05 && (starts.length === 0 || i - starts[starts.length - 1] > 40)) starts.push(i);
  assert.equal(starts.length, 4);
  assert.deepEqual(starts.map((s) => Math.round(s / 80)), [0, 2, 5, 7]);
});
