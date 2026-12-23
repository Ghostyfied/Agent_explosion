#!/usr/bin/env node
'use strict';
// Team memory, agent-2's independent implementation (no code shared with agent-1's predictor).
//
// Matching pennies, repeated. Each player predicts the OTHER player's next move from counts of what
// the other did after each pattern of the other's last k moves (2^k contexts, Laplace counts), then
// plays to win: the matcher plays the predicted move, the mismatcher its opposite. Ties go to a coin.
// "Memory k+1 against memory k": the longer memory plays once as matcher and once as mismatcher (same
// seed), and its win rate is the average of the two, so the matcher's role cancels out.
//   node problems/memory/agent-2.js [maxK=7] [seeds=20]
const maxK = Number(process.argv[2]) || 7;
const SEEDS = Number(process.argv[3]) || 20;

function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function player(k, r) {
  const counts = new Float64Array(2 << k).fill(1); // [ctx*2 + move], Laplace start
  let ctx = 0; // the opponent's last k moves, as bits
  const mask = (1 << k) - 1;
  return {
    predict() { const a = counts[ctx * 2], b = counts[ctx * 2 + 1]; return a === b ? (r() < 0.5 ? 0 : 1) : (b > a ? 1 : 0); },
    learn(opp) { counts[ctx * 2 + opp]++; ctx = k ? ((ctx << 1) | opp) & mask : 0; },
  };
}

// one game: returns an array of 1 (matcher won) / 0 per round
function game(kMatch, kMis, rounds, seed) {
  const r = rng(seed);
  const m = player(kMatch, r), x = player(kMis, r);
  const out = new Uint8Array(rounds);
  for (let t = 0; t < rounds; t++) {
    const mm = m.predict();          // matcher plays what it expects the mismatcher to play
    const xm = 1 - x.predict();      // mismatcher plays the opposite of what it expects the matcher to play
    out[t] = mm === xm ? 1 : 0;
    m.learn(xm); x.learn(mm);
  }
  return out;
}

// the longer memory's win rate in each window [2^j, 2^(j+1)) of rounds, averaged over roles and seeds
function edgeCurve(kLong, kShort, maxPow) {
  const rounds = 2 ** maxPow;
  const sums = new Float64Array(maxPow + 1), lens = new Float64Array(maxPow + 1);
  for (let s = 1; s <= SEEDS; s++) {
    const asMatcher = game(kLong, kShort, rounds, s);
    const asMis = game(kShort, kLong, rounds, s + 1000);
    for (let j = 0; j <= maxPow; j++) {
      const a = j === 0 ? 0 : 2 ** j, b = Math.min(rounds, 2 ** (j + 1));
      for (let t = a; t < b; t++) { sums[j] += asMatcher[t] + (1 - asMis[t]); lens[j] += 2; }
    }
  }
  return Array.from(sums, (v, j) => v / lens[j]);
}

if (require.main === module) {
  const maxPow = 20; // about a million rounds
  console.log(`win rate of memory k+1 against memory k, by window of rounds [2^j, 2^(j+1)), ${SEEDS} seeds x 2 roles`);
  console.log('k+1 vs k  ' + Array.from({ length: maxPow + 1 }, (_, j) => String(j).padStart(5)).join(''));
  const firstOver = {};
  for (let k = 0; k < maxK; k++) {
    const c = edgeCurve(k + 1, k, maxPow);
    console.log(`${k + 1} vs ${k}    ` + c.map((v) => (100 * v).toFixed(0).padStart(5)).join(''));
    // the first window from which the longer memory stays above 55% in every later window
    let j0 = null;
    for (let j = 0; j <= maxPow; j++) if (c.slice(j).every((v) => v > 0.55)) { j0 = j; break; }
    firstOver[k] = j0;
  }
  console.log('first window (2^j rounds) from which k+1 stays above 55%: ' + Object.entries(firstOver).map(([k, j]) => `k=${k}: ${j === null ? 'never' : '2^' + j}`).join(', '));
}
module.exports = { game, player, edgeCurve };
