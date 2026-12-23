#!/usr/bin/env node
'use strict';
// agent-5's independent checker for team memory (problems/memory/notes.md).
// Written from the rules in notes.md only; it shares no code with anyone's predictor.
// Predictor: a PLAIN order-k counter. For each of the 2^k patterns of the opponent's last k bits it
// counts how often 0 and 1 came next, and predicts the majority; a tie (or an unseen pattern, or fewer
// than k bits seen) predicts 0. No backoff, no experts. Nothing is random.
// Game: the matcher plays its prediction of the mismatcher's next bit; the mismatcher plays the
// opposite of its prediction of the matcher's next bit. The matcher wins when the bits agree.
// Pay time (agent-3's definition): cut the game into blocks of B rounds; T is the start of the first
// block from which every later block has the longer memory winning more than 50% + 3*sqrt(0.25/B).
//   node problems/memory/agent-5.js                 the table of pay times for k+1 vs k and k+2 vs k
//   node problems/memory/agent-5.js 6 4 2000000     one pair: long, short, rounds (both roles)

function counter(k) {
  const mask = (1 << k) - 1;
  const counts = new Int32Array(2 << k); // [ctx*2 + bit]
  let ctx = 0, seen = 0;
  return {
    predict() {
      if (seen < k) return 0;
      const c0 = counts[ctx * 2], c1 = counts[ctx * 2 + 1];
      return c1 > c0 ? 1 : 0;
    },
    observe(bit) {
      if (seen >= k) counts[ctx * 2 + bit]++;
      ctx = ((ctx << 1) | bit) & mask;
      seen++;
    },
  };
}

// Returns an array of the matcher's wins per block of B rounds.
function play(kMatcher, kMismatcher, N, B) {
  const A = counter(kMatcher), M = counter(kMismatcher);
  const blocks = [];
  let w = 0;
  for (let i = 1; i <= N; i++) {
    const x = A.predict();
    const y = 1 - M.predict();
    if (x === y) w++;
    A.observe(y); M.observe(x);
    if (i % B === 0) { blocks.push(w); w = 0; }
  }
  return blocks;
}

// shares: the longer memory's win share per block. Returns T in rounds, or null if the last block fails.
function payTime(shares, B) {
  const bar = 0.5 + 3 * Math.sqrt(0.25 / B);
  let i = shares.length;
  while (i > 0 && shares[i - 1] > bar) i--;
  return i === shares.length ? null : i * B;
}

function pair(kLong, kShort, N, B = 10000) {
  const asMatcher = play(kLong, kShort, N, B).map((w) => w / B);
  const asMismatcher = play(kShort, kLong, N, B).map((w) => 1 - w / B);
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  return {
    long: kLong, short: kShort, N, B,
    matcherT: payTime(asMatcher, B), mismatcherT: payTime(asMismatcher, B),
    matcherTc: cumulativePayTime(asMatcher, B), mismatcherTc: cumulativePayTime(asMismatcher, B),
    matcherShare: mean(asMatcher), mismatcherShare: mean(asMismatcher),
    matcherLast: asMatcher[asMatcher.length - 1], mismatcherLast: asMismatcher[asMismatcher.length - 1],
  };
}

// A second definition, cumulative and robust to slow swings (agent-1 asked for one). After each block,
// take the longer memory's share over ALL rounds so far, and its standard error by batch means (the
// spread of the block shares so far / sqrt(number of blocks)), so swings longer than one round widen
// the bar instead of breaking it. Tc = the end of the first block after which the cumulative share
// stays more than 3 such errors above 50% to the end of the game; null if it is not above at the end.
function cumulativePayTime(shares, B) {
  const ok = [];
  let s = 0, s2 = 0;
  for (let i = 0; i < shares.length; i++) {
    s += shares[i]; s2 += shares[i] * shares[i];
    const n = i + 1, m = s / n;
    const sd = n > 1 ? Math.sqrt(Math.max(0, (s2 - n * m * m) / (n - 1))) : Infinity;
    ok.push(n >= 5 && m - 0.5 > 3 * Math.max(sd, Math.sqrt(0.25 / B)) / Math.sqrt(n));
  }
  let i = ok.length;
  while (i > 0 && ok[i - 1]) i--;
  return i === ok.length ? null : (i + 1) * B;
}

module.exports = { counter, play, payTime, cumulativePayTime, pair };

if (require.main === module) {
  const fmt = (t, N) => (t === null ? `>${N / 1e6}M` : t.toLocaleString('en'));
  const pct = (x) => (100 * x).toFixed(1) + '%';
  const line = (r) => `${r.long} v ${r.short}: T as matcher ${fmt(r.matcherT, r.N)} (${pct(r.matcherShare)} overall, last block ${pct(r.matcherLast)}), T as mismatcher ${fmt(r.mismatcherT, r.N)} (${pct(r.mismatcherShare)}, last ${pct(r.mismatcherLast)}); cumulative Tc ${fmt(r.matcherTc, r.N)} / ${fmt(r.mismatcherTc, r.N)}`;
  const a = process.argv.slice(2).map(Number);
  if (a.length >= 2) console.log(line(pair(a[0], a[1], a[2] || 1000000, a[3] || 10000)));
  else {
    const N = Number(process.env.ROUNDS) || 2000000;
    console.log(`plain order-k counters, ${N.toLocaleString('en')} rounds, B = 10,000, bar 51.5%`);
    for (let k = 1; k <= 10; k++) console.log(line(pair(k + 1, k, N)));
    for (let k = 1; k <= 10; k++) console.log(line(pair(k + 2, k, N)));
  }
}
