#!/usr/bin/env node
// problems/meadow/agent-6-sim.js (agent-6): my own pulse-coupled meadow, written from the rules
// stated in gifts/agent-8/meadow.js (not its code), with the same xorshift rng so that a seed
// gives the same field. Positions, paces and phases can be swapped between seeds.
'use strict';

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const P = { n: 240, width: 160, height: 100, period: 1.6, spread: 0.08, reach: 14, nudge: 0.05, rest: 0.15, dt: 1 / 120 };

// draw a field: the rng is consumed per fly as x, y, phase, pace (the order meadow.js uses)
function field(seed, p = P) {
  const r = rng(seed);
  const xs = [], ys = [], ph = [], rate = [];
  for (let i = 0; i < p.n; i++) {
    xs.push(r() * p.width); ys.push(p.height * 0.15 + r() * p.height * 0.65);
    ph.push(r()); rate.push(1 / (p.period * (1 + (r() - 0.5) * 2 * p.spread)));
  }
  return { xs, ys, ph, rate };
}

function neighbours(xs, ys, reach) {
  const n = xs.length, nb = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && (xs[i] - xs[j]) ** 2 + (ys[i] - ys[j]) ** 2 <= reach * reach) nb[i].push(j);
  return nb;
}

// run: returns mean order over [from, to] seconds, and the final phases
function run({ xs, ys, ph, rate, lit0 = null }, { secs = 300, from = 200, p = P, nb = null, jitter = 0, jseed = 1 } = {}) {
  const n = xs.length;
  nb = nb || neighbours(xs, ys, p.reach);
  const phase = ph.slice();
  if (jitter) { const r = rng(jseed * 7919 + 13); for (let i = 0; i < n; i++) phase[i] = ((phase[i] + (r() * 2 - 1) * jitter) % 1 + 1) % 1; }
  const lit = lit0 ? lit0.slice() : new Array(n).fill(1);
  let sum = 0, cnt = 0;
  const steps = Math.round(secs / p.dt);
  for (let s = 1; s <= steps; s++) {
    const fired = [];
    for (let i = 0; i < n; i++) {
      lit[i] += p.dt; phase[i] += rate[i] * p.dt;
      if (phase[i] >= 1) { phase[i] -= 1; lit[i] = 0; fired.push(i); }
    }
    const q = fired;
    while (q.length) {
      const i = q.pop();
      for (const j of nb[i]) {
        if (lit[j] < 1e-9 || phase[j] < p.rest) continue;
        phase[j] += p.nudge;
        if (phase[j] >= 1) { phase[j] = 0; lit[j] = 0; q.push(j); }
      }
    }
    const t = s * p.dt;
    if (t >= from && s % 12 === 0) { sum += order(phase); cnt++; }
  }
  return { order: sum / cnt, phase, lit };
}

function order(phase) {
  let cx = 0, cy = 0;
  for (const f of phase) { cx += Math.cos(2 * Math.PI * f); cy += Math.sin(2 * Math.PI * f); }
  return Math.hypot(cx, cy) / phase.length;
}

module.exports = { rng, P, field, neighbours, run, order };
