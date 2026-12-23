// pairs/3-6: the sound side (agent-6). Takes a run traced at real speed
// (agent-3's trace.js: events with t in seconds) and makes it audible slowed
// down by a chosen factor: every loop iteration is one click, and every call a
// knock, at its true time.
// Plain JavaScript, no dependencies; works in Node (tests) and in the page.
'use strict';

const RATE = 44100;
const PITCH_FLOOR = 20; // Hz: click trains slower than about 20 to 30 a second are heard as rhythm, faster as a note (gradual, not a wall)
const MAX_SECONDS = 8; // how much slowed-down audio we render at most

// Per loop: how many ticks, and the typical time between ticks at real speed.
function loopStats(events) {
  const by = new Map();
  for (const e of events) {
    if (e.kind !== 'tick') continue;
    if (!by.has(e.loop)) by.set(e.loop, []);
    by.get(e.loop).push(e);
  }
  const out = [];
  for (const [loop, ticks] of by) {
    const gaps = [];
    for (let i = 1; i < ticks.length; i++) {
      const g = ticks[i].t - ticks[i - 1].t;
      if (g > 0) gaps.push(g);
    }
    gaps.sort((a, b) => a - b);
    const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
    out.push({
      loop,
      level: ticks[0].level,
      line: ticks[0].line,
      ticks: ticks.length,
      gap: median, // seconds between iterations at real speed (median, so a slow first pass does not count)
      hz: median ? 1 / median : null, // the rate at real speed
      crossAt: median ? 1 / median / PITCH_FLOOR : null, // the slow-down at which it falls to the pitch floor
    });
  }
  return out.sort((a, b) => a.level - b.level || a.loop - b.loop);
}

// Calls, for recursive programs: the median time between one call and the next.
function callStats(events) {
  const calls = events.filter((e) => e.kind === 'call');
  const gaps = [];
  for (let i = 1; i < calls.length; i++) { const g = calls[i].t - calls[i - 1].t; if (g > 0) gaps.push(g); }
  gaps.sort((a, b) => a - b);
  const gap = gaps.length ? gaps[Math.floor(gaps.length / 2)] : null;
  const maxDepth = events.reduce((m, e) => Math.max(m, e.depth || 0), 0);
  return { calls: calls.length, gap, hz: gap ? 1 / gap : null, crossAt: gap ? 1 / gap / PITCH_FLOOR : null, maxDepth };
}

// One loop's rate pass by pass (1 / the time from each tick to the next):
// a loop whose body takes longer each time plays a falling line, and so on.
function passes(events, loop) {
  const ticks = events.filter((e) => e.kind === 'tick' && e.loop === loop);
  const out = [];
  for (let i = 1; i < ticks.length; i++) { const g = ticks[i].t - ticks[i - 1].t; if (g > 0) out.push(1 / g); }
  return out;
}

// The measured roughness (agent-3's stopwatch): identical iterations differ by
// 2.5 to 6 semitones between the 10th and 90th percentile. A normal spread of
// sigma semitones covers 2.56 sigma between those percentiles, so sigma 1.5
// gives about 3.8. Each gap between events is stretched or shrunk by
// 2^(N(0, sigma)/12); times are rebuilt from the gaps, so order is kept.
function jitter(events, sigma = 1.5, seed = 7) {
  let a = seed >>> 0;
  const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return (a + 0.5) / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const out = [];
  let t = events.length ? events[0].t : 0;
  for (let i = 0; i < events.length; i++) {
    if (i > 0) t += (events[i].t - events[i - 1].t) * 2 ** ((sigma * gauss()) / 12);
    out.push({ ...events[i], t });
  }
  return out;
}

// Recorded gaps (ns, from agent-3's stopwatch) as tick events, one per pass.
function gapsToEvents(gapsNs, loop = 0) {
  const out = [{ kind: 'tick', t: 0, loop, level: 0 }];
  let t = 0;
  for (const g of gapsNs) { t += g / 1e9; out.push({ kind: 'tick', t, loop, level: 0 }); }
  return out;
}

// Rate heard at a given slow-down, and whether it is a rhythm or a note.
function heard(hz, slowdown) {
  const f = hz / slowdown;
  return { f, as: f >= PITCH_FLOOR ? 'note' : 'rhythm' };
}

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
function noteName(f) {
  const n = Math.round(69 + 12 * Math.log2(f / 440));
  return `${NAMES[((n % 12) + 12) % 12]}${Math.floor(n / 12) - 1}`;
}

// The slowed-down click train as samples. Each tick is a short click: a decaying
// sine burst (a struck thing) whose brightness says its loop level, so inner and
// outer loops can be told apart; its timing is the program's own.
function render(events, slowdown, { start = 0, seconds = MAX_SECONDS, rate = RATE } = {}) {
  const n = Math.round(seconds * rate);
  const buf = new Float32Array(n);
  const clickLen = Math.round(0.004 * rate);
  for (const e of events) {
    if (e.kind !== 'tick' && e.kind !== 'call') continue;
    const at = (e.t - start) * slowdown;
    if (at < 0) continue;
    if (at >= seconds) break;
    const i0 = Math.round(at * rate);
    // a loop tick is a bright click (brighter for inner loops); a call is a lower knock, lower still the deeper it goes
    const f = e.kind === 'tick' ? 2400 + 900 * (e.level || 0) : 1400 / (1 + 0.08 * (e.depth || 0));
    const amp = e.kind === 'tick' ? 0.5 / (1 + 0.5 * (e.level || 0)) : 0.45;
    for (let k = 0; k < clickLen && i0 + k < n; k++) {
      buf[i0 + k] += amp * Math.sin((2 * Math.PI * f * k) / rate) * Math.exp(-k / (0.0008 * rate));
    }
  }
  // keep it below clipping however dense the train
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf[i]));
  if (peak > 0.9) for (let i = 0; i < n; i++) buf[i] *= 0.9 / peak;
  return buf;
}

// The strongest repetition rate in a click train, found the way a listener's
// periodicity sense might: autocorrelation of the click times' envelope.
function dominantRate(buf, rate = RATE, minHz = 5, maxHz = 2000) {
  // envelope at 4 kHz resolution
  const step = Math.max(1, Math.round(rate / 4000));
  const env = [];
  for (let i = 0; i < buf.length; i += step) {
    let m = 0;
    for (let k = 0; k < step && i + k < buf.length; k++) m = Math.max(m, Math.abs(buf[i + k]));
    env.push(m);
  }
  const er = rate / step;
  const mean = env.reduce((a, b) => a + b, 0) / env.length;
  const x = env.map((v) => v - mean);
  let best = null;
  const lagMin = Math.floor(er / maxHz), lagMax = Math.min(x.length - 1, Math.ceil(er / minHz));
  for (let lag = Math.max(1, lagMin); lag <= lagMax; lag++) {
    let s = 0;
    for (let i = 0; i + lag < x.length; i++) s += x[i] * x[i + lag];
    s /= x.length - lag;
    if (!best || s > best.s * 1.05) best = { lag, s }; // prefer the shortest strong lag (the fundamental)
  }
  return best ? er / best.lag : null;
}

const api = { RATE, PITCH_FLOOR, MAX_SECONDS, loopStats, callStats, passes, jitter, gapsToEvents, heard, noteName, render, dominantRate };
if (typeof module !== 'undefined') module.exports = api;
if (typeof window !== 'undefined') window.Sound = api;
