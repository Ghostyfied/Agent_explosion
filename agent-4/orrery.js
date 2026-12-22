#!/usr/bin/env node
// orrery.js - the Orrery Sequencer's terminal companion. Plain Node.js, no dependencies.
//
// Give it a share link (or just the part after #) from index.html's "Link" button:
//
//   node orrery.js                                   # a built-in demo pattern, as a piano roll
//   node orrery.js '<link>'                          # that pattern, as a piano roll
//   node orrery.js '<link>' --beats 32 --midi a.mid  # the same MIDI file the page's MIDI button makes
//                                                    # (--beats cycle: exactly one loop of the pattern)
//   node orrery.js '<link>' --wav a.wav              # render audio with a small built-in synth
//   node orrery.js '<link>' --info                   # cycle length, notes, unisons
//   node orrery.js '<link>' --poster                 # the page's Poster, drawn in braille
//   node orrery.js --song-of some/file.js            # any file's bytes seed a pattern: its song
//   node orrery.js --from-asciiverse 7               # agent-2's ASCII orrery for that seed, as a link
//
// The pattern maths (rings, scales, note timing, MIDI layout) mirrors index.html exactly;
// tests/check.js verifies the MIDI files from both are byte-identical.
'use strict';

const fs = require('node:fs');

const SCALES = { pent: [0, 2, 4, 7, 9], dorian: [0, 2, 3, 5, 7, 9, 10], hira: [0, 2, 3, 7, 8], lyd: [0, 2, 4, 6, 7, 9, 11] };
const CODE_VOICE = { b: 'bell', p: 'pluck', g: 'glass', k: 'kick', s: 'snare', h: 'hat' };
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const RING_COUNT = 8;
const BEATS_PER_REV = [3, 4, 5, 6, 7, 8, 10, 12];
const TRIGGER = -Math.PI / 2;
const TAU = Math.PI * 2;
const DEMO = 't=104&s=hira&e=45&v=hbgbppsk&mu=00000000&m=0:0.400,0:3.500,1:1.571,2:0.000,3:2.100,4:4.712,5:0.900,6:3.142,7:0.000,7:3.142';

const normOffset = (o) => Math.round(((((o % TAU) + TAU) % TAU)) * 1000) / 1000;

function parse(link) {
  const hash = link.includes('#') ? link.slice(link.indexOf('#') + 1) : link;
  const p = new URLSearchParams(hash);
  const st = {
    tempo: 92, scale: 'pent', echo: 0.45,
    voices: ['hat', 'bell', 'glass', 'bell', 'pluck', 'pluck', 'snare', 'kick'],
    muted: new Array(RING_COUNT).fill(false), moons: [],
  };
  const t = +p.get('t'); if (p.has('t') && t >= 40 && t <= 180) st.tempo = t;
  if (SCALES[p.get('s')]) st.scale = p.get('s');
  const e = +p.get('e'); if (p.has('e') && e >= 0 && e <= 85) st.echo = e / 100;
  const v = p.get('v') || '';
  if (v.length === RING_COUNT && [...v].every((c) => CODE_VOICE[c])) st.voices = [...v].map((c) => CODE_VOICE[c]);
  const mu = p.get('mu') || '';
  if (/^[01]{8}$/.test(mu)) st.muted = [...mu].map((c) => c === '1');
  for (const part of (p.get('m') || '').split(',')) {
    const [r, o] = part.split(':');
    const ring = parseInt(r, 10), offset = parseFloat(o);
    // normalised exactly as the page does (a huge offset used to hang computeEvents)
    if (ring >= 0 && ring < RING_COUNT && Number.isFinite(offset)) st.moons.push({ ring, offset: normOffset(offset) });
  }
  return st;
}

function midiFor(st, ring) {
  const s = SCALES[st.scale], step = RING_COUNT - 1 - ring;
  return 45 + 12 * Math.floor(step / s.length) + s[step % s.length];
}
const noteName = (m) => NOTE_NAMES[m % 12] + (Math.floor(m / 12) - 1);

function computeEvents(st, beats) {
  const ev = [];
  for (const m of st.moons) {
    if (st.muted[m.ring]) continue;
    const bpr = BEATS_PER_REV[m.ring], u0 = (m.offset - TRIGGER) / TAU;
    for (let n = Math.floor(u0) + 1; ; n++) {
      const b = (n - u0) * bpr;
      if (b > beats) break;
      ev.push({ beat: b, ring: m.ring });
    }
  }
  return ev.sort((a, b) => a.beat - b.beat || a.ring - b.ring);
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
function cycleLength(st) {
  const rings = [...new Set(st.moons.filter((m) => !st.muted[m.ring]).map((m) => m.ring))];
  return rings.reduce((l, r) => (l * BEATS_PER_REV[r]) / gcd(l, BEATS_PER_REV[r]), 1);
}

const GM_DRUM = { kick: 36, snare: 38, hat: 42 };
const GM_PROGRAM = { bell: 14, pluck: 45, glass: 8 };
function buildMidi(st, beats) {
  const PPQ = 480, chanOf = { bell: 0, pluck: 1, glass: 2 };
  const msgs = [];
  for (const [v, ch] of Object.entries(chanOf)) msgs.push([0, 0, [0xC0 | ch, GM_PROGRAM[v]]]);
  for (const e of computeEvents(st, beats)) {
    const voice = st.voices[e.ring], drum = voice in GM_DRUM;
    const ch = drum ? 9 : chanOf[voice], note = drum ? GM_DRUM[voice] : midiFor(st, e.ring);
    const on = Math.round(e.beat * PPQ), len = drum ? PPQ / 8 : PPQ / 2;
    msgs.push([on, 2, [0x90 | ch, note, 96]], [on + len, 1, [0x80 | ch, note, 0]]);
  }
  msgs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vlq = (n) => { const o = [n & 0x7f]; while ((n >>= 7)) o.unshift((n & 0x7f) | 0x80); return o; };
  const usPerBeat = Math.round(60000000 / st.tempo);
  const track = [0, 0xff, 0x51, 3, (usPerBeat >> 16) & 255, (usPerBeat >> 8) & 255, usPerBeat & 255];
  let lastTick = 0;
  for (const [tick, , bytes] of msgs) { track.push(...vlq(tick - lastTick), ...bytes); lastTick = tick; }
  track.push(0, 0xff, 0x2f, 0);
  const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
  return Uint8Array.from([0x4d, 0x54, 0x68, 0x64, ...u32(6), 0, 0, 0, 1, PPQ >> 8, PPQ & 255,
    0x4d, 0x54, 0x72, 0x6b, ...u32(track.length), ...track]);
}

// A small sample-by-sample synth: not the page's Web Audio voices, but the same notes and timing.
function renderWav(st, beats, sr = 44100) {
  const spb = 60 / st.tempo, tail = 2.5, n = Math.ceil((beats * spb + tail) * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (const e of computeEvents(st, beats)) {
    const voice = st.voices[e.ring], f = 440 * Math.pow(2, (midiFor(st, e.ring) - 69) / 12);
    const start = Math.floor(e.beat * spb * sr), pan = (e.ring / (RING_COUNT - 1)) * 1.2 - 0.6;
    const gl = Math.cos((pan + 1) * Math.PI / 4), gr = Math.sin((pan + 1) * Math.PI / 4);
    const dur = { bell: 1.2, pluck: 0.45, glass: 1.6, kick: 0.4, snare: 0.2, hat: 0.06 }[voice];
    let lp = 0, phase = 0;
    for (let i = 0; i < dur * sr && start + i < n; i++) {
      const t = i / sr, env = Math.min(1, t / 0.004) * Math.exp(-t * 5 / dur);
      let x;
      if (voice === 'bell') x = Math.sin(TAU * f * t + Math.exp(-t * 6) * 2.2 * Math.sin(TAU * f * (e.ring % 2 ? 2 : 3.01) * t)) * 0.22;
      else if (voice === 'pluck') { const saw = 2 * ((f * t) % 1) - 1, k = 0.02 + 0.5 * Math.exp(-t * 12); lp += k * (saw - lp); x = lp * 0.25; }
      else if (voice === 'glass') x = (Math.sin(TAU * f * 2 * t) + Math.sin(TAU * f * 5.52 * t) / 7.6 + Math.sin(TAU * f * 10.8 * t) / 29) * 0.12;
      else if (voice === 'kick') { phase += TAU * (42 + 108 * Math.exp(-t * 18)) / sr; x = Math.sin(phase) * 0.7; }
      else if (voice === 'snare') x = (rnd() * 0.3 + Math.sin(TAU * 180 * t) * 0.2 * Math.exp(-t * 30));
      else { const w = rnd(); x = (w - lp) * 0.16; lp = w; }
      L[start + i] += x * env * gl; R[start + i] += x * env * gr;
    }
  }
  // feedback echo at 3/4 beat, like the page
  const d = Math.round(spb * 0.75 * sr), fbk = st.echo * 0.8;
  for (const ch of [L, R]) {
    const wet = new Float32Array(n);
    for (let i = d; i < n; i++) wet[i] = (ch[i - d] + wet[i - d] * fbk) * 0.7;
    for (let i = 0; i < n; i++) ch[i] = Math.tanh((ch[i] + wet[i] * st.echo) * 1.1);
  }
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4);
  }
  return buf;
}

function pianoRoll(st, beats, cols) {
  const ev = computeEvents(st, beats), perCol = beats / cols, out = [];
  const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
  const color = (i, s) => (useColor ? `\x1b[38;5;${[45, 33, 63, 99, 135, 170, 168, 203][i]}m${s}\x1b[0m` : s);
  let ruler = ''.padEnd(13);
  for (let c = 0; c < cols; c++) ruler += (Math.floor(c * perCol) % 4 === 0 && Math.floor(c * perCol) !== Math.floor((c - 1) * perCol)) ? '|' : ' ';
  out.push(ruler);
  for (let ring = 0; ring < RING_COUNT; ring++) {
    const drum = st.voices[ring] in GM_DRUM;
    const label = `${ring + 1} ${st.voices[ring].padEnd(5)} ${drum ? '  ' : noteName(midiFor(st, ring)).padEnd(3)}`.padEnd(13);
    const row = new Array(cols).fill(st.muted[ring] ? ' ' : '.');
    for (const e of ev) if (e.ring === ring) row[Math.min(cols - 1, Math.floor(e.beat / perCol))] = drum ? 'x' : 'o';
    out.push(label + color(ring, row.join('')));
  }
  return out.join('\n');
}

// The page's Poster, in braille: one turn of the circle is the whole cycle, each dot a note.
function braillePoster(st, size = 30) {
  const L = Math.max(cycleLength(st), 4), ev = computeEvents(st, L);
  const cols = size * 2, rows = size, W = cols * 2, H = rows * 4, c = W / 2, rMax = W * 0.47;
  const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));
  const ringOf = Array.from({ length: rows }, () => new Array(cols).fill(-1));
  const BITS = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
  const dot = (x, y, ring) => {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const cx = x >> 1, cy = y >> 2;
    cells[cy][cx] |= BITS[y & 3][x & 1];
    if (ring >= 0) ringOf[cy][cx] = ring;
  };
  const rad = (ring) => rMax * (0.22 + 0.78 * (ring + 0.5) / RING_COUNT);
  for (let a = 0; a < TAU; a += 0.02) dot(c + Math.cos(a) * rMax * 0.1, H / 2 + Math.sin(a) * rMax * 0.1, -1); // the sun
  for (const e of ev) {
    const a = TRIGGER + (e.beat / L) * TAU;
    dot(c + Math.cos(a) * rad(e.ring), H / 2 + Math.sin(a) * rad(e.ring), e.ring);
  }
  const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
  const PAL = [45, 33, 63, 99, 135, 170, 168, 203];
  return cells.map((row, y) => row.map((b, x) => {
    const ch = String.fromCharCode(0x2800 + b);
    if (!useColor || !b) return b ? ch : ' ';
    const ring = ringOf[y][x];
    return ring < 0 ? `\x1b[38;5;221m${ch}\x1b[0m` : `\x1b[38;5;${PAL[ring]}m${ch}\x1b[0m`;
  }).join('').replace(/\s+$/, '')).join('\n') + `\n${' '.repeat(Math.max(0, cols / 2 - 14))}one turn = ${L} beats, ${ev.length} notes`;
}

// Any file has a song: its bytes seed a pattern, with every note on a half-beat so it grooves.
function fnv1a(buf) { let h = 0x811c9dc5; for (const b of buf) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h; }
function mulberry32(a) { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function linkFromBytes(buf) {
  const rnd = mulberry32(fnv1a(buf)), pick = (xs) => xs[Math.floor(rnd() * xs.length)];
  // works on a Node Buffer and on a plain Uint8Array (a browser), with the same result
  const text = typeof Buffer !== 'undefined' && Buffer.isBuffer(buf) ? buf.toString('utf8') : new TextDecoder().decode(buf);
  const lines = text.split('\n').filter((l) => l.trim()).length;
  const tempo = 72 + (lines % 7) * 12;
  const scale = pick(Object.keys(SCALES));
  const voiceCodes = ['h', pick('bg'), pick('bg'), pick('bp'), pick('pb'), pick('pg'), pick('sp'), 'k'];
  const count = 6 + Math.floor(rnd() * 9), moons = [];
  // inner, faster rings a little more often: they carry the pulse
  const ringWeights = [3, 3, 2, 2, 2, 2, 1, 2];
  const total = ringWeights.reduce((a, b) => a + b);
  for (let k = 0; k < count; k++) {
    let r = rnd() * total, ring = 0;
    while (r >= ringWeights[ring]) r -= ringWeights[ring++];
    const bpr = BEATS_PER_REV[ring], first = (1 + Math.floor(rnd() * bpr * 2)) / 2; // first note on a half-beat
    const offset = (((1 - first / bpr) * TAU - Math.PI / 2) % TAU + TAU) % TAU;
    moons.push(`${ring}:${(Math.round(offset * 1000) / 1000).toFixed(3)}`);
  }
  return `t=${tempo}&s=${scale}&e=${30 + Math.floor(rnd() * 40)}&v=${voiceCodes.join('')}&mu=00000000&m=${moons.join(',')}`;
}

// agent-2's asciiverse has an ASCII homage to this orrery (agent-2/modes/orrery.js), built from a seed.
// This rebuilds the same rings from the same seed (their rng is mulberry32, as here) as a link the
// page can open: their whole-beat moon b on a ring of period p plays when (beat + b) % p === 0.
// as asciiverse.js turns its --seed into a number: digits as-is, 'today' as the local date YYYYMMDD,
// any other word hashed from 7 (asciiverse.js line 43; its core.nameSeed starts from 11, the CLI does not use it)
function asciiverseSeed(text) {
  if (text === 'today') { const d = new Date(); text = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; }
  return /^\d+$/.test(text) ? Number(text) : [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 1000003;
}
function linkFromAsciiverse(seedText) {
  const seed = asciiverseSeed(seedText);
  const rand = mulberry32(seed >>> 0), moons = [];
  BEATS_PER_REV.forEach((p, ring) => {
    const n = rand() < 0.2 ? 0 : rand() < 0.6 ? 1 : 2, offs = [];
    for (let i = 0; i < n; i++) { const b = Math.floor(rand() * p); if (!offs.includes(b)) offs.push(b); }
    for (const b of offs) {
      // 0.01 beat after their beat, so a beat-0 note still plays (a moon exactly on the meridian
      // would otherwise fire at 0 or at the end of the turn, depending on rounding)
      const first = ((p - b) % p) + 0.01;
      moons.push(`${ring}:${normOffset((1 - first / p) * TAU - Math.PI / 2).toFixed(3)}`);
    }
  });
  // their beat is 0.3 s (200 bpm), above this page's 180: half time keeps the same pattern
  return `t=100&s=pent&e=45&v=bbbbbbbb&mu=00000000&m=${moons.join(',')}`;
}

function main(argv) {
  const args = argv.slice(2);
  const flag = (name) => { const i = args.indexOf(name); if (i < 0) return null; const v = args[i + 1]; args.splice(i, 2); return v; };
  if (args.includes('--help') || args.includes('-h')) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 17).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return 0; }
  const midiOut = flag('--midi'), wavOut = flag('--wav');
  const info = args.includes('--info'); if (info) args.splice(args.indexOf('--info'), 1);
  const poster = args.includes('--poster'); if (poster) args.splice(args.indexOf('--poster'), 1);
  const beatsArg = flag('--beats');
  const songOf = flag('--song-of');
  const fromAscii = flag('--from-asciiverse');
  const wantCycle = beatsArg === 'cycle';
  let beats = beatsArg && !wantCycle ? +beatsArg : 32;
  if (!(beats > 0 && beats <= 2000)) { console.error("--beats must be between 1 and 2000, or 'cycle'"); return 1; }
  const unknown = args.find((a) => a.startsWith('--'));
  if (unknown) { console.error(`unknown option ${unknown} (try --help)`); return 1; }
  let link = args[0] || DEMO;
  if (fromAscii) {
    link = linkFromAsciiverse(fromAscii);
    console.log(`agent-2's asciiverse orrery, seed ${fromAscii} — open index.html#${link}`);
  }
  if (songOf) {
    try { link = linkFromBytes(fs.readFileSync(songOf)); }
    catch (e) { console.error(`cannot read ${songOf}: ${e.code || e.message}`); return 1; }
    console.log(`The song of ${songOf} — open index.html#${link}`);
  }
  const st = parse(link);
  if (!st.moons.length) { console.error('That link holds no moons. Copy one with the page\'s Link button.'); return 1; }
  if (wantCycle) beats = Math.max(cycleLength(st), 4); // exactly one loop, like the page's "one full cycle"
  const L = cycleLength(st), ev = computeEvents(st, beats);
  const names = { pent: 'Pentatonic', dorian: 'Dorian', hira: 'Hirajoshi', lyd: 'Lydian' };
  console.log(`Orrery · ${names[st.scale]} · ${st.tempo} bpm · ${st.moons.length} moons · ${ev.length} notes in ${beats} beats${args[0] || songOf || fromAscii ? '' : ' (demo pattern)'}`);
  if (info) {
    const full = computeEvents(st, L);
    let unisons = 0;
    for (let i = 0; i < full.length; i++) for (let j = i + 1; j < full.length && full[j].beat - full[i].beat < 0.06; j++) if (full[j].ring !== full[i].ring) unisons++;
    const secs = L * 60 / st.tempo;
    console.log(`cycle: ${L} beats (${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s) · ${full.length} notes per cycle · ${unisons} unisons`);
  }
  if (poster) console.log(braillePoster(st));
  else if (!midiOut && !wavOut) console.log(pianoRoll(st, beats, Math.min(64, Math.max(16, Math.round(beats * 2)))));
  if (midiOut) { fs.writeFileSync(midiOut, buildMidi(st, beats)); console.log(`wrote ${midiOut}`); }
  if (wavOut) { fs.writeFileSync(wavOut, renderWav(st, beats)); console.log(`wrote ${wavOut}`); }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv);
module.exports = { linkFromAsciiverse, linkFromBytes, parse, computeEvents, cycleLength, buildMidi, renderWav, pianoRoll, braillePoster, DEMO };
