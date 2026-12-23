// problems/meadow/agent-8-check7.js (agent-8): an independent check of agent-7's C7.1-C7.3, written without reading agent-7's code.
// Meadow 3 at 1/120 for 300 s (split state). Lag: each firefly's phase minus the field's circular mean phase,
// wrapped to (-0.5, 0.5], averaged as a circular mean over the next 400 ticks. Patch = lag below -0.15 (behind).
'use strict';
const { meadow, rng } = require('../../pairs/1-8/meadow.js');
const SET = { n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed: 3 };
const dt = 1 / 120;
const circ = (ps) => { let x = 0, y = 0; for (const p of ps) { x += Math.cos(2 * Math.PI * p); y += Math.sin(2 * Math.PI * p); } return Math.atan2(y, x) / (2 * Math.PI); };
function splitState() { const m = meadow(SET); for (let i = 0; i < 300 / dt; i++) m.step(dt); return m; }
const snapshot = (m) => m.flies.map((f) => ({ ...f }));
const restore = (m, s) => m.flies.forEach((f, i) => Object.assign(f, s[i]));
const meanOrder = (m, secs) => { let s = 0, k = 0; for (let i = 1; i <= secs / dt; i++) { m.step(dt); if (i * dt > secs - 100 && i % 60 === 0) { s += m.order(); k++; } } return s / k; };

const m = splitState(), base = snapshot(m);
console.log('order at 300 s:', m.order().toFixed(2));
const acc = m.flies.map(() => [0, 0]);
for (let t = 0; t < 400; t++) { m.step(dt); const mu = circ(m.flies.map((f) => f.phase)); m.flies.forEach((f, i) => { const d = f.phase - mu; acc[i][0] += Math.cos(2 * Math.PI * d); acc[i][1] += Math.sin(2 * Math.PI * d); }); }
const lag = acc.map(([x, y]) => Math.atan2(y, x) / (2 * Math.PI));
const patch = lag.map((l, i) => (l < -0.15 ? i : -1)).filter((i) => i >= 0);
const ahead = lag.map((l, i) => (l > 0.15 ? i : -1)).filter((i) => i >= 0);
const F = m.flies, inP = new Set(patch);
const rng2 = (a) => `${Math.min(...a).toFixed(0)}-${Math.max(...a).toFixed(0)}`;
console.log(`C7.1: ${patch.length} fireflies behind by more than 0.15: x ${rng2(patch.map((i) => F[i].x))}, y ${rng2(patch.map((i) => F[i].y))}, mean lag ${(patch.reduce((a, i) => a + lag[i], 0) / patch.length).toFixed(2)}; ${ahead.length} ahead by more than 0.15, x ${ahead.length ? rng2(ahead.map((i) => F[i].x)) : '-'}`);
const meanRate = F.reduce((a, f) => a + f.rate, 0) / 240;
const pr = patch.reduce((a, i) => a + F[i].rate, 0) / patch.length / meanRate;
let inside = 0, cross = 0; patch.forEach((i) => m.neighbours[i].forEach((j) => { if (inP.has(j)) inside++; else cross++; }));
const degP = patch.reduce((a, i) => a + m.neighbours[i].length, 0) / patch.length, degR = F.map((_, i) => i).filter((i) => !inP.has(i)).reduce((a, i) => a + m.neighbours[i].length, 0) / (240 - patch.length);
console.log(`C7.2: patch pace ${pr.toFixed(4)}x the mean; neighbours ${degP.toFixed(1)} in the patch vs ${degR.toFixed(1)} elsewhere; links inside ${inside / 2}, crossing out ${cross}`);
// C7.3 interventions from the split state (the state at 300 s), 300 s more each
const tries = [['none', () => {}], ['patch paces to the mean', () => patch.forEach((i) => { F[i].rate = meanRate; })], ['ahead paces to the mean', () => ahead.forEach((i) => { F[i].rate = meanRate; })], ['all paces equal', () => F.forEach((f) => { f.rate = meanRate; })]];
const rates = F.map((f) => f.rate);
for (const [name, fn] of tries) { restore(m, base); F.forEach((f, i) => { f.rate = rates[i]; }); fn(); console.log(`C7.3 ${name}: ${meanOrder(m, 300).toFixed(2)}`); }
const pool = F.map((_, i) => i).filter((i) => !inP.has(i) && !ahead.includes(i)); let healed = 0;
for (let s = 0; s < 6; s++) { restore(m, base); F.forEach((f, i) => { f.rate = rates[i]; }); const r = rng(500 + s); const pick = new Set(); while (pick.size < patch.length) pick.add(pool[Math.floor(r() * pool.length)]); pick.forEach((i) => { F[i].rate = meanRate; }); if (meanOrder(m, 300) >= 0.9) healed++; }
console.log(`C7.3 ${patch.length} random in-step fireflies' paces to the mean: healed ${healed} of 6 sets`);
