// Tests for numbers.js: every claim the page makes, and the functions behind them against brute force.
// Run: node --test numbers/test/
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const N = require('../numbers.js');

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const bruteDivisors = (n) => range(1, n).filter((d) => n % d === 0);
const brutePrime = (n) => n >= 2 && range(2, n - 1).every((k) => n % k !== 0);

// every sentence on the page about divisors and primes
for (const claim of N.CLAIMS) {
  test(`claim "${claim.id}": ${claim.text.slice(0, 70)}…`, () => {
    assert.equal(claim.check(), true);
  });
}

// the page's "How to read it" sentences
for (const how of N.HOW) {
  test(`how-to-read "${how.id}": ${how.text.slice(0, 60)}…`, () => assert.equal(how.check(), true));
}
test('the tick limit named on the page is the one the sound uses', () => {
  assert.match(N.HOW.find((h) => h.id === 'how-sound').text, new RegExp(`Divisors above ${N.MAX_TICKS} hum`));
  assert.equal(N.voices(N.MAX_TICKS * 2).find((v) => v.d === N.MAX_TICKS).role, 'ticks');
  assert.equal(N.voices((N.MAX_TICKS + 1) * 2).find((v) => v.d === N.MAX_TICKS + 1).role, 'hum');
});

// the numbers written inside a claim's sentence are the ones the mathematics gives
const numbersIn = (text) => (text.match(/\d[\d,]*/g) || []).map((x) => Number(x.replace(/,/g, '')));
const claim = (id) => N.CLAIMS.find((c) => c.id === id).text;
test('the highly composite list on the page is the computed one', () => {
  const listed = numbersIn(claim('highly'));
  assert.deepEqual(listed, N.highlyComposite(5040));
});
test('the perfect numbers and prime counts on the page are the computed ones', () => {
  assert.deepEqual(numbersIn(claim('perfect')).slice(-5), [10000, 6, 28, 496, 8128]);
  assert.deepEqual(range(1, 9999).filter(N.isPerfect), [6, 28, 496, 8128]);
  assert.deepEqual(numbersIn(claim('many-primes')).slice(0, 6), [25, 100, 168, 1000, 1229, 10000]);
  assert.deepEqual([100, 1000, 10000].map((k) => N.primesBelow(k).length), [25, 168, 1229]);
});
test('the worked example 360 on the page is right', () => {
  assert.match(claim('count'), /360 = 2³ · 3² · 5 has 4 · 3 · 2 = 24 divisors/);
  assert.deepEqual(N.factorize(360), [[2, 3], [3, 2], [5, 1]]);
  assert.equal(N.divisors(360).length, 24);
});
test('the everyday sentence: its list of ways to split 360 is the start of the real one', () => {
  const listed = numbersIn(claim('everyday'));
  assert.deepEqual(listed.slice(0, 3), [24, 60, 360]);
  assert.deepEqual(listed.slice(4, 16), N.divisors(360).slice(1, 13));
  assert.equal(listed[16], N.tau(360));
});
test('the 840 sentence: smallest common multiple of 1..8, with 32 divisors', () => {
  assert.equal(range(1, 8).reduce(N.lcm, 1), 840);
  assert.equal(N.tau(840), 32);
  assert.ok(range(1, 839).every((m) => N.tau(m) < 32));
});
test('the squares listed on the page are the first five squares, and odd divisor counts', () => {
  assert.deepEqual(numbersIn(claim('squares')), [1, 4, 9, 16, 25]);
  assert.ok([1, 4, 9, 16, 25].every((n) => N.isSquare(n) && N.tau(n) % 2 === 1));
});

// the functions themselves, against brute force
test('divisors, tau, sigma and isPrime agree with brute force up to 1500', () => {
  for (const n of range(1, 1500)) {
    const d = bruteDivisors(n);
    assert.deepEqual(N.divisors(n), d, `divisors(${n})`);
    assert.equal(N.tau(n), d.length);
    assert.equal(N.sigma(n), d.reduce((s, x) => s + x, 0));
    assert.equal(N.isPrime(n), brutePrime(n), `isPrime(${n})`);
  }
});
test('factorize multiplies back to n, with primes in increasing order', () => {
  for (const n of range(1, 5000)) {
    const f = N.factorize(n);
    assert.equal(f.reduce((x, [p, a]) => x * p ** a, 1), n);
    assert.ok(f.every(([p], i) => brutePrime(p) && (i === 0 || p > f[i - 1][0])));
  }
});
test('bad input is refused, not silently wrong', () => {
  for (const bad of [0, -3, 2.5, NaN, Infinity]) {
    assert.throws(() => N.divisors(bad), RangeError);
    assert.throws(() => N.factorize(bad), RangeError);
  }
});
test('a voice per divisor: the root, ticks, hums and the shimmer', () => {
  const v12 = N.voices(12);
  assert.deepEqual(v12.map((v) => v.d), [1, 2, 3, 4, 6, 12]);
  assert.deepEqual(v12.map((v) => v.role), ['root', 'ticks', 'ticks', 'ticks', 'ticks', 'shimmer']);
  assert.deepEqual(v12.map((v) => v.ticks), [0, 2, 3, 4, 6, 0]);
  assert.deepEqual(N.voices(1).map((v) => v.role), ['root']);
  const v360 = N.voices(360);
  assert.ok(v360.filter((v) => v.role === 'hum').every((v) => v.d > N.MAX_TICKS));
  // every note is within four octaves above the root
  for (const n of range(1, 3000)) for (const v of N.voices(n)) assert.ok(v.hz >= N.ROOT_HZ - 1e-9 && v.hz < N.ROOT_HZ * 2 ** (N.MAX_OCTAVES + 1), `${n}/${v.d}`);
});
test('note names: the root is C3, a fifth above is G3 (+2 cents, just intonation), and 12 is described voice by voice', () => {
  assert.equal(N.noteName(N.ROOT_HZ), 'C3');
  assert.equal(N.noteName(440), 'A4');
  assert.equal(N.noteName(N.voiceFrequency(3)), 'G3 +2¢');   // 3:2 is 702 cents, two above the piano's 700
  assert.equal(N.noteName(N.voiceFrequency(5)), 'E3 −14¢');  // 5:4 is 386 cents, fourteen below 400
  assert.deepEqual(N.describeSound(12), ['1: the held root, C3', '2: 2 ticks, C4', '3: 3 ticks, G3 +2¢', '4: 4 ticks, C5', '6: 6 ticks, G4 +2¢', '12: a quiet shimmer, G5 +2¢']);
  assert.deepEqual(N.describeSound(7), ['1: the held root, C3', '7: a quiet shimmer, B♭3 −31¢']);
});
test('every sentence says how far its check goes', () => {
  for (const c of [...N.CLAIMS, ...N.HOW]) assert.ok(typeof c.checked === 'string' && c.checked.length > 0, c.id);
});
test("Euclid's step: the product of the first k primes, plus 1, has a prime factor outside them", () => {
  const ps = N.primesBelow(30);
  for (let k = 1; k <= 10; k++) {
    const list = ps.slice(0, k), m = list.reduce((a, b) => a * b, 1) + 1;
    assert.ok(N.factorize(m).every(([p]) => !list.includes(p)), `k=${k}: ${m}`);
  }
  // 2·3·5·7·11·13 + 1 = 30031 = 59 · 509: not prime itself, but its factors are new
  assert.deepEqual(N.factorize(30031), [[59, 1], [509, 1]]);
});
test('the octave cap is real and stated: 8, 16 and 32 sound the same; 3, 6, 12 climb', () => {
  assert.match(N.CLAIMS.find((c) => c.id === 'octave').text, /up to three octaves/);
  assert.equal(N.voiceFrequency(16), N.voiceFrequency(8));
  assert.equal(N.voiceFrequency(32), N.voiceFrequency(8));
  assert.equal(N.voiceFrequency(48), N.voiceFrequency(24));
  assert.ok(Math.abs(N.voiceFrequency(12) - 4 * N.voiceFrequency(3)) < 1e-9);
});
test('colours: same colour exactly when the same note', () => {
  assert.equal(N.voiceHue(3), N.voiceHue(12));
  assert.notEqual(N.voiceHue(3), N.voiceHue(5));
  assert.equal(N.voiceHue(1), N.voiceHue(64));
});
test("'the only even prime': 2 is prime and no other even number is", () => {
  assert.ok(N.isPrime(2));
  for (let m = 4; m <= 10000; m += 2) assert.ok(!N.isPrime(m), m);
});
test('agrees with the opening terms listed in the OEIS entries the page links to', () => {
  // copied from oeis.org A000005, A000040, A002182 and A000396 (read 2026-12-22)
  assert.deepEqual(range(1, 8).map(N.tau), [1, 2, 2, 3, 2, 4, 2, 4]);
  assert.deepEqual(N.primesBelow(20), [2, 3, 5, 7, 11, 13, 17, 19]);
  assert.deepEqual(N.highlyComposite(48), [1, 2, 4, 6, 12, 24, 36, 48]);
  assert.deepEqual(range(1, 10000).filter(N.isPerfect), [6, 28, 496, 8128]);
});
test('the picture limits named in the copies sentence are the constants the page uses', () => {
  const t = N.CLAIMS.find((c) => c.id === 'copies').text;
  assert.match(t, new RegExp(`at most ${N.MAX_COPIES} of them and the polygon has at most ${N.MAX_COPY_CORNERS} corners`));
  assert.match(N.CLAIMS.find((c) => c.id === 'polygon').text, /for d from 3 up; 2 gives a line across the middle, and 1 a single point/);
});
test('the computations tell right from wrong: a wrong list differs, a non-divisor draws no polygon', () => {
  // the same kind of check as the 'highly' claim, given a wrong list
  assert.notEqual(N.highlyComposite(5040).join(','), '1,2,4,6,12,24,36,48,60,120,180,240,360,720,1080,1260');
  // the polygon check really draws: 8 points with step 3 visit all 8, never a triangle
  assert.equal(N.walk(8, 3).length, 8);
  assert.equal(N.polygon(8, 3), null);
  assert.deepEqual(N.polygon(12, 4), [0, 3, 6, 9]);
});
