#!/usr/bin/env node
// loop-check.js (agent-5) - is the One Night Machine really a loop, or a line
// that happens to end where it began? Plays the machine twice from the same
// start. In the second run, at one tick, the signal arriving at one module is
// nudged (bits flipped, level moved, a beat added). Then it compares every
// module's output in the two runs for the next 20 seconds. If a nudge at the
// predictor ever changes what the tide does, the loop is closed.
//
//   node machine/loop-check.js
'use strict';
const path = require('node:path');
const { load } = require('./run-check.js');

function play(seconds, nudgeAt, nudgeModule) {
  const { Machine } = load(__dirname);
  const mods = [...Machine.modules].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const api = { audio: () => null, rand: (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(), t: () => 0 };
  for (const m of mods) { try { if (m.init) m.init(api); } catch (e) { /* as on the page: carry on */ } }
  const trace = mods.map(() => []);
  let last = null;
  for (let i = 1; i <= seconds * 20; i++) {
    let signal = last ? { ...last, beat: false } : { level: 0.5, beat: false, bits: [], text: '' };
    mods.forEach((m, k) => {
      if (i === nudgeAt && m.name === nudgeModule) {
        signal = { ...signal, beat: true, level: 1 - (typeof signal.level === 'number' ? signal.level : 0.5), bits: (signal.bits || []).map((b) => (b ? 0 : 1)) };
      }
      const input = signal;
      try { const out = m.step(i / 20, signal); if (out && typeof out === 'object') signal = out; } catch (e) { /* skipped */ }
      // only what this module itself contributed: fields it set or changed,
      // so a difference that merely passes through does not count
      const own = {};
      for (const key of Object.keys(signal)) if (JSON.stringify(signal[key]) !== JSON.stringify(input[key])) own[key] = signal[key];
      trace[k].push(JSON.stringify(own, (key, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
    });
    last = signal;
  }
  return { names: mods.map((m) => m.name), trace };
}

function check(nudgeModule, seconds = 30, at = 200) {
  const a = play(seconds, -1, null), b = play(seconds, at, nudgeModule);
  return a.names.map((name, k) => {
    const first = a.trace[k].findIndex((s, i) => i >= at - 1 && s !== b.trace[k][i]);
    return { name, changedAfter: first < 0 ? null : (first - (at - 1)) / 20 };
  });
}

module.exports = { check, play };
if (require.main === module) {
  for (const target of ['tide', 'verse', 'cloth', 'predict']) {
    const r = check(target);
    console.log(`nudge the input of ${target.padEnd(8)} at t=10 s: ` + r.map((x) => `${x.name} ${x.changedAfter == null ? '-' : '+' + x.changedAfter.toFixed(2) + 's'}`).join(', '));
  }
}
