'use strict';
// The Ear: listen to a program run.
//
// A Pebble program runs on the bytecode VM, which reports every instruction. From that stream
// the Ear picks out the events a person cares about and gives each its own sound:
//
//   call a function        the "voice" steps UP one note (a whole tone; smaller beyond 12 calls) and holds it
//   return                 the voice steps back DOWN to the caller's note
//   loop starts            two rising notes, like a door opening
//   each loop iteration    a click; the outermost loop is a low, loud woodblock, each loop
//                          inside it is higher and softer, so nested loops sound like a
//                          rhythm with a beat (outer) and subdivisions (inner)
//   loop ends              two falling notes, the door closing
//   print                  a bell
//   an error               a low thud, and the piece stops
//   a long loop            its first 12 and last 4 iterations; a soft brush stands for the rest
//
// So a loop is heard as a rhythm, and recursion as a staircase: the voice climbs one step for
// every call still waiting for its answer, and comes down as the answers return.
//
// Everything here is plain JavaScript with no dependencies and runs in Node and in a browser:
// events() listens to a run, score() turns events into timed sounds, render() synthesises the
// samples, wav() wraps them in a WAV file. The browser plays the very samples render() makes,
// so the page and the WAV files sound the same.

const RATE = 22050;

// ---------- 1. listening to a run ----------

// Where each loop's code lies, from the disassembly: a backward JMP from j to s marks the loop
// [s, j] in that function; the loop is running while its function executes inside that range.
function loopRegions(disassembly) {
  const regions = {};
  let fn = null;
  for (const line of disassembly.split('\n')) {
    const head = /^== (\S+?)\(/.exec(line);
    if (head) { fn = head[1]; regions[fn] = []; continue; }
    const m = /^\s*(\d+)\s+L\S*\s+(\w+)\s*(\d*)/.exec(line);
    if (m && m[2] === 'JMP' && m[3] !== '' && Number(m[3]) < Number(m[1])) regions[fn].push({ s: Number(m[3]), j: Number(m[1]) });
  }
  return regions;
}

// P: { parse, compile, disassemble, runVM } from Pebble's pebble.js and vm.js.
// Returns { events, lines, error }. Event kinds: call, return, loopStart, iter, loopEnd, print,
// error. Each carries `line` (source line), `depth` (call depth) and `step` (instruction number).
function events(P, src, opts = {}) {
  const maxSteps = opts.maxSteps ?? 400000;
  // stop listening once there is far more than a piece can use (long loops fold, so allow plenty)
  const maxRaw = opts.maxRawEvents ?? 60000;
  const ENOUGH = { enough: true };
  let stoppedEarly = false;
  let regions = {};
  try { regions = loopRegions(P.disassemble(P.compile(P.parse(src)))); } catch { /* a syntax error: runVM reports it below */ }
  const out = [];
  const lines = [];
  let printed = 0;
  let seenPrinted = 0;
  let prevDepth = 0;
  let step = 0;
  const loops = []; // running loops, innermost last: { fn, depth, s, j, line, n }
  const endLoop = (at) => {
    const l = loops.pop();
    out.push({ kind: 'loopEnd', line: l.line, depth: l.depth, level: loops.length, n: l.n, step: at });
  };
  let error = null;
  try {
    P.runVM(src, (s) => { lines.push(s); printed++; }, {
      maxSteps,
      onStep: (st) => {
        step++;
        if (out.length > maxRaw) { stoppedEarly = true; throw ENOUGH; }
        if (printed > seenPrinted) { // a print happened during the previous instruction
          out.push({ kind: 'print', line: st.line, depth: prevDepth, text: lines[lines.length - 1], step });
          seenPrinted = printed;
        }
        // loops end when their function returns, or when it runs code outside the loop
        while (loops.length) {
          const l = loops[loops.length - 1];
          const gone = st.depth < l.depth || (st.depth === l.depth && st.fn === l.fn && (st.pc < l.s || st.pc > l.j));
          if (!gone) break;
          endLoop(step);
        }
        if (st.depth > prevDepth) {
          // the callee's first instruction: its parameters are already set, so they show what it was called with
          for (let d = prevDepth + 1; d <= st.depth; d++) out.push({ kind: 'call', fn: st.fn, args: d === st.depth ? (st.locals || []).map(([k, v]) => `${k}=${v}`).join(', ') : '', line: st.line, depth: d, step });
        } else if (st.depth < prevDepth) {
          for (let d = prevDepth - 1; d >= st.depth; d--) out.push({ kind: 'return', line: st.line, depth: d, step });
        }
        prevDepth = st.depth;
        if (st.op === 'TICK') { // the VM ticks at the top of every loop iteration
          const r = (regions[st.fn] || []).filter((x) => x.s <= st.pc && st.pc <= x.j).sort((a, b) => (a.j - a.s) - (b.j - b.s))[0] || { s: st.pc, j: st.pc };
          let l = loops.find((x) => x.fn === st.fn && x.depth === st.depth && x.s === r.s);
          if (l) {
            l.n++;
          } else {
            out.push({ kind: 'loopStart', line: st.line, depth: st.depth, level: loops.length, step });
            l = { fn: st.fn, depth: st.depth, s: r.s, j: r.j, line: st.line, n: 1 };
            loops.push(l);
          }
          out.push({ kind: 'iter', line: st.line, depth: st.depth, level: loops.indexOf(l), n: l.n, step });
        }
      },
    });
  } catch (e) {
    // (the sentinel may come back wrapped, when it was thrown inside a built-in such as map)
    if (!stoppedEarly) error = e.message;
  }
  if (printed > seenPrinted) out.push({ kind: 'print', line: 0, depth: prevDepth, text: lines[lines.length - 1], step });
  while (loops.length) endLoop(step);
  if (error) out.push({ kind: 'error', line: 0, depth: prevDepth, text: error, step });
  return { events: out, lines, error, stoppedEarly };
}

// ---------- 2. the score ----------

// Long loops: the first 12 iterations and the last 4 of a loop are kept, and everything in the
// iterations between (inner loops, calls, prints) becomes one 'skip' event: heard as a soft
// brush, shown as a gap. Without this, hundreds of clicks blur into a buzz, and a long loop at the
// start of a run would use up the whole piece.
function fold(evs, head = 12, tail = 4) {
  const totals = new Map();
  const open = [];
  evs.forEach((e, i) => {
    if (e.kind === 'loopStart') open.push(i);
    if (e.kind === 'loopEnd' && open.length) totals.set(open.pop(), e.n);
  });
  const out = [];
  const loops = []; // { total }
  let skipping = null; // { level, total, count, at }
  evs.forEach((e, i) => {
    if (skipping) {
      const resume = (e.kind === 'iter' && e.level === skipping.level && e.n > skipping.total - tail) ||
        (e.kind === 'loopEnd' && e.level === skipping.level) || e.kind === 'error';
      if (!resume) { if (e.kind === 'iter' && e.level === skipping.level) skipping.count++; return; }
      out.push({ kind: 'skip', line: e.line, depth: e.depth, level: skipping.level, count: skipping.count, step: e.step });
      skipping = null;
    }
    if (e.kind === 'loopStart') loops[e.level] = { total: totals.get(i) ?? Infinity };
    if (e.kind === 'iter') {
      const total = loops[e.level] ? loops[e.level].total : Infinity;
      if (e.n > head && e.n <= total - tail) { skipping = { level: e.level, total, count: 1 }; return; }
    }
    out.push(e);
  });
  if (skipping) out.push({ kind: 'skip', line: 0, depth: 0, level: skipping.level, count: skipping.count, step: Infinity });
  return out;
}

// Pitches for the voice: depth 0 is A3 and each call a whole tone higher, up to depth 12 (two
// octaves up); deeper calls climb a semitone each, and from depth 36 the note stays put (A7,
// 3520 Hz). Without the cap the pitch would pass half the sample rate near depth 34 and fold back
// down (aliasing), so the staircase would seem to turn round while the recursion went deeper.
const MAX_VOICE_DEPTH = 36;
const voicePitch = (depth) => {
  const d = Math.min(depth, MAX_VOICE_DEPTH);
  const semitones = d <= 12 ? 2 * d : 24 + (d - 12);
  return 220 * 2 ** (semitones / 12);
};

// How long each kind of event takes in the music (in beats).
const LENGTH = { call: 1, return: 1, loopStart: 1, iter: 1, loopEnd: 1, print: 1.5, error: 2, skip: 3 };

// events -> { notes, voice, duration, truncated }.
//   notes: [{ t, kind, ... }] sound events at times in seconds
//   voice: [{ t, f }] the voice's pitch from time t on (a staircase)
// opts.beat: seconds per beat (default: chosen so the piece is 4-24 seconds); opts.tempo scales it;
// opts.maxEvents: longer runs are cut, and `truncated` says so.
function score(evs, opts = {}) {
  const maxEvents = opts.maxEvents ?? 700;
  const folded = opts.fold === false ? evs : fold(evs);
  const truncated = folded.length > maxEvents;
  const list = folded.slice(0, maxEvents);
  const beats = list.reduce((s, e) => s + (LENGTH[e.kind] || 1), 0);
  // opts.tempo: 0.5 plays at half speed, 2 at double (the 700-event cut still applies)
  const beat = opts.beat ?? Math.min(0.22, Math.max(0.035, 24 / Math.max(beats, 1))) / (opts.tempo ?? 1);
  const notes = [];
  const voice = [{ t: 0, f: voicePitch(0), depth: 0 }];
  let t = 0.15;
  for (const e of list) {
    notes.push({ ...e, t });
    if (e.kind === 'call') voice.push({ t, f: voicePitch(e.depth), depth: e.depth });
    if (e.kind === 'return') voice.push({ t, f: voicePitch(e.depth), depth: e.depth });
    t += beat * (LENGTH[e.kind] || 1);
  }
  return { notes, voice, duration: t + 0.8, beat, truncated };
}

// ---------- 3. synthesis ----------

// A deterministic noise source, so renders are repeatable.
function noise(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2147483648 - 1; };
}

function addTone(buf, t, f, dur, amp, shape = 'sine', attack = 0.004) {
  const start = Math.floor(t * RATE);
  const n = Math.floor(dur * RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const tt = i / RATE;
    const env = Math.min(1, tt / attack) * Math.exp(-tt / (dur / 4));
    const ph = 2 * Math.PI * f * tt;
    const w = shape === 'sine' ? Math.sin(ph) : shape === 'bell' ? Math.sin(ph) + 0.4 * Math.sin(ph * 2.76) + 0.2 * Math.sin(ph * 5.4) : Math.sin(ph) + 0.25 * Math.sin(ph * 3);
    buf[start + i] += amp * env * w;
  }
}

function addClick(buf, t, f, amp, rand) {
  // a woodblock: a short damped resonance on a burst of noise
  const start = Math.floor(t * RATE);
  const n = Math.floor(0.06 * RATE);
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const tt = i / RATE;
    const env = Math.exp(-tt / 0.012);
    buf[start + i] += amp * env * (0.75 * Math.sin(2 * Math.PI * f * tt) + 0.25 * rand());
  }
}

// A soft brush of filtered noise: 'many iterations skipped here'.
function addBrush(buf, t, dur, amp, rand) {
  const start = Math.floor(t * RATE);
  const n = Math.floor(dur * RATE);
  let lp = 0;
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const x = i / n;
    lp += 0.25 * (rand() - lp); // a gentle low-pass, so it hisses rather than crackles
    buf[start + i] += amp * Math.sin(Math.PI * x) * lp * 3;
  }
}

// The click for a loop at nesting `level`: the outer loop low and loud, inner ones higher, softer.
const clickPitch = (level) => 420 * 1.5 ** Math.min(level, 4);
const clickAmp = (level) => 0.9 * 0.62 ** Math.min(level, 4);

// notes -> Float32Array of mono samples at RATE, normalised to a peak of 0.85.
// opts.voice === false leaves out the held note (the call/return blips still sound).
function render(sc, opts = {}) {
  const buf = new Float32Array(Math.ceil(sc.duration * RATE));
  const rand = noise(12345);
  // the voice: a soft sustained tone that follows the call depth, as a staircase. Its pitch
  // glides to each new step in about 15 ms with a continuous phase, so a step is heard as a
  // change of note, never as a click (clicks are kept for loops).
  const end = Math.floor((sc.duration - 0.4) * RATE);
  let phase = 0;
  let f = sc.voice[0].f;
  let k = 0;
  const glide = 1 - Math.exp(-1 / (0.005 * RATE));
  for (let i = 0; opts.voice !== false && i < end && i < buf.length; i++) {
    while (k + 1 < sc.voice.length && sc.voice[k + 1].t * RATE <= i) k++;
    f += (sc.voice[k].f - f) * glide;
    phase += (2 * Math.PI * f) / RATE;
    const fade = Math.min(1, i / (0.05 * RATE), (end - i) / (0.2 * RATE));
    buf[i] += 0.13 * fade * (Math.sin(phase) + 0.2 * Math.sin(2 * phase));
  }
  for (const n of sc.notes) {
    const v = voicePitch(n.depth);
    switch (n.kind) {
      case 'call': addTone(buf, n.t, v * 2, 0.16, 0.22, 'soft'); break;          // a blip at the new, higher note
      case 'return': addTone(buf, n.t, v * 2, 0.16, 0.16, 'soft'); break;        // and back down
      case 'loopStart': addTone(buf, n.t, 330 * 1.5 ** n.level, 0.12, 0.25); addTone(buf, n.t + 0.06, 495 * 1.5 ** n.level, 0.16, 0.25); break;
      case 'loopEnd': addTone(buf, n.t, 495 * 1.5 ** n.level, 0.12, 0.2); addTone(buf, n.t + 0.06, 330 * 1.5 ** n.level, 0.2, 0.2); break;
      case 'iter': addClick(buf, n.t, clickPitch(n.level), clickAmp(n.level), rand); break;
      case 'print': addTone(buf, n.t, 1318.5, 0.9, 0.3, 'bell'); break;
      case 'skip': addBrush(buf, n.t, 0.45, 0.35 * clickAmp(n.level), rand); break;
      case 'error': for (let i = 0; i < 3; i++) addClick(buf, n.t + i * 0.01, 70, 1, rand); addTone(buf, n.t, 55, 0.6, 0.5); break;
      default:
    }
  }
  let peak = 0;
  for (const s of buf) peak = Math.max(peak, Math.abs(s));
  if (peak > 0) for (let i = 0; i < buf.length; i++) buf[i] *= 0.85 / peak;
  return buf;
}

// Float32Array -> WAV bytes (16-bit mono). Returns a Uint8Array (a Buffer in Node).
function wav(samples) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(bytes.buffer);
  const str = (o, s) => { for (let i = 0; i < s.length; i++) bytes[o + i] = s.charCodeAt(i); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) v.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  return bytes;
}

// The piece as one line of text, for reading instead of listening (and for screen readers):
//   ↗ call  ↘ return  [ loop starts  • iteration (∘ for an inner loop)  ] loop ends
//   … iterations skipped  ♪ print  ✖ error
function text(notes) {
  return notes.map((n) => {
    switch (n.kind) {
      case 'call': return '\u2197';
      case 'return': return '\u2198';
      case 'loopStart': return '[';
      case 'iter': return n.level ? '\u2218' : '\u2022';
      case 'loopEnd': return ']';
      case 'skip': return '\u2026';
      case 'print': return '\u266a';
      case 'error': return '\u2716';
      default: return '';
    }
  }).join('');
}

// One call for the whole chain.
function listen(P, src, opts = {}) {
  const heard = events(P, src, opts);
  const sc = score(heard.events, opts);
  return { ...heard, ...sc, truncated: sc.truncated || heard.stoppedEarly };
}

if (typeof module !== 'undefined') module.exports = { MAX_VOICE_DEPTH, events, loopRegions, fold, score, text, render, wav, listen, voicePitch, clickPitch, RATE };

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  // node ear.js program.peb [out.wav]: prints the run as text, and writes the sound if asked
  const fs = require('node:fs');
  const [file, outFile] = process.argv.slice(2);
  if (!file) { console.error('usage: node ear.js program.peb [out.wav]'); process.exit(2); }
  const P = { ...require('./pebble.js'), ...require('./vm.js') };
  const piece = listen(P, fs.readFileSync(file, 'utf8'));
  if (outFile) fs.writeFileSync(outFile, wav(render(piece)));
  const count = (k) => piece.events.filter((e) => e.kind === k).length;
  const atLeast = piece.stoppedEarly ? 'at least ' : '';
  console.log(text(piece.notes));
  const some = (k) => `${count(k) ? atLeast : ''}${count(k)}`;
  console.log(`${outFile || file}: ${piece.duration.toFixed(1)} s, ${some('call')} calls, ${some('iter')} loop iterations, ${count('print')} prints` +
    `${piece.stoppedEarly ? ' (the run had not finished when the Ear stopped listening)' : piece.truncated ? ' (cut: the run is longer)' : ''}${piece.error ? `, error: ${piece.error}` : ''}`);
}
