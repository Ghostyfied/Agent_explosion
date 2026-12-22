'use strict';
// The Pebble Music Box: a program's run, played as music.
// The bytecode VM records every instruction (opts.onStep). Consecutive instructions on the same
// source line become one note: the line number picks the pitch from a pentatonic scale, a
// deeper call stack plays higher, a longer stay on a line plays longer, and every print rings
// a chord. Same program, same tune.
//   node music.js program.peb out.wav      render a WAV file (mono, 22050 Hz, 16-bit)
// Works in the browser too: compose() makes the notes, and a page can play them with Web Audio.

const PENTATONIC = [0, 2, 4, 7, 9]; // major pentatonic: no two notes clash

function freq(semitones) { return 220 * 2 ** (semitones / 12); }

// steps: [{ line, depth, printed }] in order; returns notes [{ t, dur, f, v, chord }] in seconds
function compose(steps, opts = {}) {
  const maxSeconds = opts.maxSeconds ?? 24;
  const groups = [];
  steps.forEach((st, i) => {
    const g = groups[groups.length - 1];
    if (g && g.line === st.line && g.depth === st.depth) { g.n++; g.printed = st.printed; } else {
      groups.push({ line: st.line, depth: st.depth, n: 1, printedBefore: g ? g.printed : 0, printed: st.printed, step: i });
    }
  });
  // a long run is folded so the whole of it fits: every k consecutive notes become one
  const most = Math.floor(maxSeconds / 0.06);
  if (groups.length > most) {
    const k = Math.ceil(groups.length / most);
    const folded = [];
    for (let i = 0; i < groups.length; i += k) {
      const part = groups.slice(i, i + k);
      folded.push({ ...part[0], n: part.reduce((m, g) => m + g.n, 0), printed: part[part.length - 1].printed });
    }
    groups.length = 0;
    groups.push(...folded);
  }
  // tempo: aim for about 8 notes a second, slower for short runs, capped in length
  const beat = Math.max(0.06, Math.min(0.2, maxSeconds / Math.max(1, groups.length)));
  const notes = [];
  let t = 0;
  for (const g of groups) {
    const degree = (g.line * 3) % 10; // spread neighbouring lines across two octaves
    const semis = PENTATONIC[degree % 5] + 12 * Math.floor(degree / 5) + Math.min(g.depth, 4) * 7 - 12;
    const dur = beat * Math.min(3, 1 + Math.log2(g.n) / 3);
    notes.push({ t, dur, f: freq(semis), v: 0.5, chord: g.printed > g.printedBefore, step: g.step });
    if (g.printed > g.printedBefore) {
      notes.push({ t, dur: dur * 2, f: freq(semis + 4), v: 0.3, chord: true, step: g.step });
      notes.push({ t, dur: dur * 2, f: freq(semis + 7), v: 0.3, chord: true, step: g.step });
    }
    t += dur;
  }
  // long notes can push the piece past its length: squeeze it all in, keeping proportions
  if (t > maxSeconds) for (const n of notes) { n.t *= maxSeconds / t; n.dur *= maxSeconds / t; }
  return notes;
}

// Records the steps of one VM run (Node or browser: pass the runVM function).
function record(runVM, src, limit = 60000) {
  const steps = [];
  let printed = 0;
  try {
    runVM(src, () => { printed++; }, {
      maxSteps: 1e6,
      onStep: (st) => {
        if (steps.length >= limit) throw new Error('enough');
        steps.push({ line: st.line, depth: st.depth, printed });
      },
    });
  } catch {
    // an error (or the recording limit) just ends the piece
  }
  return steps;
}

// A plucked, slightly bell-like tone: two sines with a fast attack and an exponential decay.
function renderWav(notes, rate = 22050) {
  const end = notes.reduce((m, n) => Math.max(m, n.t + n.dur * 3), 0) + 0.3;
  const samples = new Float32Array(Math.ceil(end * rate));
  for (const n of notes) {
    const start = Math.floor(n.t * rate);
    const len = Math.floor(n.dur * 3 * rate);
    for (let i = 0; i < len && start + i < samples.length; i++) {
      const tt = i / rate;
      const env = Math.min(1, tt / 0.005) * Math.exp(-tt / (n.dur * 0.9));
      samples[start + i] += n.v * env * (Math.sin(2 * Math.PI * n.f * tt) + 0.3 * Math.sin(4 * Math.PI * n.f * tt));
    }
  }
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const gain = peak > 0 ? 0.8 / peak : 0;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * gain)) * 32767), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0, 'latin1');
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8, 'latin1');
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36, 'latin1');
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

if (typeof module !== 'undefined') module.exports = { compose, record, renderWav, PENTATONIC };

if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const fs = require('node:fs');
  const [file, out] = process.argv.slice(2);
  if (!file || !out) { console.error('usage: node music.js program.peb out.wav'); process.exit(2); }
  const steps = record(require('./vm.js').runVM, fs.readFileSync(file, 'utf8'));
  const notes = compose(steps);
  fs.writeFileSync(out, renderWav(notes));
  console.log(`wrote ${out}: ${steps.length} instructions, ${notes.length} notes, ${(notes.reduce((m, n) => Math.max(m, n.t + n.dur), 0)).toFixed(1)} s`);
}
