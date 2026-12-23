// The toy's promises, checked on every loop: the guesser learns a loop exactly when the loop needs no
// more memory than it has, and a steady kick drum makes the evenly spread loops learnable.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { order, createGuesser } = require('./toy.js');
const toBits = (s) => [...s].map((c) => (c === 'x' ? 1 : 0));
const kickOf = (n) => Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 1 : 0));
function lapMisses(bits, kick, mem, laps = 12) {
  const g = createGuesser(mem); const out = []; let t = 0;
  for (let l = 0; l < laps; l++) { let m = 0; for (let i = 0; i < bits.length; i++) { if (g.guess(bits, kick, i, t) !== bits[i]) m++; g.learn(bits, kick, i, t); t++; } out.push(m); }
  return out;
}
test('the tresillo needs 7 steps and stumps the 8-pad guesser; with a kick every 4 steps it needs only 2 and is learned', () => {
  const b = toBits('x..x..x.');
  assert.strictEqual(order(b), 7);
  assert.ok(lapMisses(b, null, 5).slice(-3).every((m) => m > 0));
  assert.strictEqual(order(b, kickOf(8)), 2);
  assert.ok(lapMisses(b, kickOf(8), 5).slice(-3).every((m) => m === 0));
});
test('on every 8-pad and 12-pad loop, with and without the kick, the guesser learns exactly the loops that need no more memory than it has', () => {
  for (const [n, mem] of [[8, 5], [12, 6]]) for (const kick of [null, kickOf(n)]) for (let m = 1; m < (1 << n) - 1; m++) {
    const b = Array.from({ length: n }, (_, i) => (m >> i) & 1);
    const last = lapMisses(b, kick, mem, 10).slice(-3);
    if (order(b, kick) <= mem) assert.ok(last.every((x) => x === 0), `${n} ${kick ? 'kick' : ''} ${b.join('')} should be learned`);
    else assert.ok(last.every((x) => x > 0), `${n} ${kick ? 'kick' : ''} ${b.join('')} should stump it`);
  }
});
test('the kick never makes a loop harder, and rescues about three in four of the 12-pad stumpers', () => {
  let stump = 0, rescued = 0;
  for (let m = 1; m < 4095; m++) {
    const b = Array.from({ length: 12 }, (_, i) => (m >> i) & 1);
    assert.ok(order(b, kickOf(12)) <= order(b), b.join(''));
    if (order(b) > 6) { stump++; if (order(b, kickOf(12)) <= 6) rescued++; }
  }
  assert.strictEqual(`${rescued} of ${stump}`, '1032 of 1416');
});
