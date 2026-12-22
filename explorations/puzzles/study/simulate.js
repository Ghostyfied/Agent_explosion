#!/usr/bin/env node
// Makes believable fake results to test analyze.js: simulated players whose solving time grows
// with the puzzle's reasoning share by a chosen amount (and with steps by another), plus noise.
// The output is clearly marked as simulated and never mixed with real results.
// Usage: node simulate.js [players=30] [reasonEffect=1.0] [stepsEffect=0.3] [giveUpAt: give up past this many times one's usual] > fake.txt
'use strict';
require('./puzzles.js');
const S = globalThis.STUDY;
const [players = 30, reasonEffect = 1.0, stepsEffect = 0.3, giveUpAt = Infinity] = process.argv.slice(2).map(Number);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function simulate(n, rE, sE, seed = 7, giveUpAt = Infinity) {
  const r = rng(seed), gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const steps = S.puzzles.map((p) => p.steps), mS = steps.reduce((a, b) => a + b) / steps.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const speed = gauss() * 0.4; // some people are faster overall
    const set = S.sets[i % S.sets.length];
    const order = S.puzzles.filter((p) => p.set === set).map((p) => p.id).sort(() => r() - 0.5);
    const puzzles = [{ id: 'warmup', pos: 0, s: 60, hints: 0, changes: 30, undos: 1, gaveUp: false, rating: 1, why: [] }];
    order.forEach((id, k) => {
      const p = S.puzzles.find((q) => q.id === id);
      const logS = Math.log(150) + speed + rE * (p.reasonShare - 0.5) + sE * ((p.steps - mS) / 10) + gauss() * 0.25;
      const felt = Math.max(1, Math.min(5, Math.round(3 + 2.5 * rE * (p.reasonShare - 0.5) + gauss() * 0.7)));
      const s = +Math.exp(logS).toFixed(1), quit = s > giveUpAt * 150 * Math.exp(speed); // gives up past giveUpAt times their usual
      puzzles.push({ id, pos: k + 1, s: quit ? +(giveUpAt * 150 * Math.exp(speed)).toFixed(1) : s, hints: 0, changes: 60, undos: 2, gaveUp: quit, rating: felt, why: [] });
    });
    out.push({ v: 1, study: 'picross-difficulty', puzzleSet: S.version, set, session: `sim${i}`, date: 'simulated', experience: 'simulated', input: 'none', order: ['warmup', ...order], at: 9, puzzles });
  }
  return out;
}
if (require.main === module) for (const s of simulate(players, reasonEffect, stepsEffect, 7, giveUpAt)) console.log(JSON.stringify(s));
// noise per solve: 0.25 on log time (about a quarter faster or slower than the person's usual);
// people differ in overall speed by 0.4 on log time. Both are guesses, stated so they can be changed.
module.exports = { simulate };
