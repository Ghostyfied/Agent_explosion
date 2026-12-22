#!/usr/bin/env node
// Loom: a four-to-eight shaft weaving-draft simulator for the terminal.
// A draft is three lists: threading (which shaft each warp end is on), tie-up
// (which shafts each treadle lifts) and treadling (which treadle each weft pick
// uses). From them the drawdown — the cloth — follows. Plain Node, no deps.
'use strict';
const path = require('node:path');

// ---------- the model ----------

// Parse a compact draft: "T:1234 U:12,23,34,41 P:1234" (threading, tie-up, picks).
// Digits are shafts / treadles, 1-based. `*N` repeats the preceding group N times:
// "1234*3" is 123412341234. Groups may be bracketed: "(12)*2 4321".
function expand(seq) {
  // Whitespace separates groups, so "1234*2 4321" repeats only 1234.
  return seq.trim().split(/\s+/).filter(Boolean).flatMap((g) => expandGroup(g));
}

function expandGroup(seq, colours = false) {
  let s = seq;
  const group = colours ? /\(([ab]+)\)\*(\d+)|([ab]+)\*(\d+)/ : /\(([0-9]+)\)\*(\d+)|([0-9]+)\*(\d+)/;
  let m;
  while ((m = group.exec(s))) {
    const body = m[1] ?? m[3];
    const n = Number(m[2] ?? m[4]);
    // a guard against links like 1*99999999, which would hang the page
    if (s.length + body.length * n > 4000) throw new Error('that sequence is too long: at most 4000 threads');
    s = s.slice(0, m.index) + body.repeat(n) + s.slice(m.index + m[0].length);
  }
  if (colours) {
    if (!/^[ab]*$/.test(s)) throw new Error(`not a colour order (a = dark, b = light): "${seq}"`);
    return [...s];
  }
  if (!/^[1-8]*$/.test(s)) throw new Error(`not a shaft sequence: "${seq}"`);
  return [...s].map(Number);
}

// Colour orders: W: for the warp ends, F: for the weft picks, a = dark and b = light,
// repeated to fill. Without them the warp is light and the weft dark.
function expandColours(seq) {
  return seq.trim().split(/\s+/).filter(Boolean).flatMap((g) => expandGroup(g, true));
}

function parseDraft(text) {
  const parts = {};
  for (const tok of text.trim().split(/\s+(?=[TUPWF]:)/)) {
    const m = /^([TUPWF]):(.*)$/s.exec(tok);
    if (!m) throw new Error(`bad draft part: "${tok}" (expected T:, U:, P:, and optionally W: and F:)`);
    parts[m[1]] = m[2].trim();
  }
  for (const k of 'TUP') if (parts[k] === undefined) throw new Error(`draft is missing ${k}:`);
  const threading = expand(parts.T);
  const tieup = parts.U.split(',').map((t) => new Set(expand(t)));
  const treadling = expand(parts.P);
  const d = { threading, tieup, treadling };
  if (parts.W) d.warpColours = expandColours(parts.W);
  if (parts.F) d.weftColours = expandColours(parts.F);
  return validate(d);
}

function validate(d) {
  if (!d.threading.length) throw new Error('threading is empty');
  if (!d.treadling.length) throw new Error('treadling is empty');
  if (d.warpColours && !d.warpColours.length) throw new Error('warp colour order is empty');
  if (d.weftColours && !d.weftColours.length) throw new Error('weft colour order is empty');
  for (const t of d.treadling)
    if (t > d.tieup.length) throw new Error(`treadle ${t} is used but the tie-up has only ${d.tieup.length}`);
  return d;
}

// cloth[row][col] === true when the warp is on top at that crossing.
function drawdown(d) {
  return d.treadling.map((tr) => d.threading.map((shaft) => d.tieup[tr - 1].has(shaft)));
}

// Colour-and-weave: what colour shows at each crossing, 'a' (dark) or 'b' (light).
// The thread on top shows; its colour comes from the warp or weft colour order.
function colourDrawdown(d) {
  const wc = d.warpColours ?? ['b'], fc = d.weftColours ?? ['a'];
  return drawdown(d).map((row, j) => row.map((up, i) => (up ? wc[i % wc.length] : fc[j % fc.length])));
}

// What the eye sees: true where the crossing shows light, false where it shows dark.
// For a plain draft that is just the drawdown (light warp over dark weft).
const face = (d) => colourDrawdown(d).map((row) => row.map((c) => c === 'b'));

// Longest run of one colour in a line: a float. Long floats snag; weavers check them.
function longestRun(line, value) {
  let best = 0, cur = 0;
  for (const v of line) { cur = v === value ? cur + 1 : 0; if (cur > best) best = cur; }
  return best;
}

function analyse(cloth) {
  const cols = cloth[0].map((_, c) => cloth.map((r) => r[c]));
  const warpFloat = Math.max(...cols.map((c) => longestRun(c, true)));
  const weftFloat = Math.max(...cloth.map((r) => longestRun(r, false)));
  const up = cloth.flat().filter(Boolean).length;
  const total = cloth.length * cloth[0].length;
  // A line that is all warp or all weft means a thread that never interlaces: no cloth.
  const loose = cloth.some((r) => r.every((v) => v === r[0])) || cols.some((c) => c.every((v) => v === c[0]));
  return { warpFloat, weftFloat, warpFace: up / total, holdsTogether: !loose };
}

// ---------- the pattern book ----------

const BOOK = {
  plain:       { name: 'Plain weave',     draft: 'T:(12)*16 U:1,2 P:(12)*8' },
  basket:      { name: 'Basket weave',    draft: 'T:(1122)*8 U:1,2 P:(1122)*4' },
  twill:       { name: '2/2 twill',       draft: 'T:(1234)*8 U:12,23,34,41 P:(1234)*4' },
  herringbone: { name: 'Herringbone',     draft: 'T:(1234)*2(4321)*2 1234*2 4321*2 U:12,23,34,41 P:(1234)*4' },
  goose:       { name: "Goose-eye",       draft: 'T:12341234321432 1234123 4321432 U:12,23,34,41 P:12341234321432 1234123' },
  rosepath:    { name: 'Rosepath',        draft: 'T:1234321412343214 1234321412343214 U:12,23,34,41 P:1234321412343214' },
  waffle:      { name: 'Waffle',          draft: 'T:(1234321)*4 U:123,12,1,4 P:(1234321)*2' },
  satin:       { name: '5-end satin',     draft: 'T:(12345)*6 U:1,3,5,2,4 P:(13524)*3' },
  houndstooth: { name: 'Houndstooth',     draft: 'T:(1234)*8 U:12,23,34,41 P:(1234)*4 W:(aaaabbbb)*4 F:(aaaabbbb)*2' },
  logcabin:    { name: 'Log cabin',       draft: 'T:(12)*16 U:1,2 P:(12)*12 W:(ab)*4(ba)*4 F:(ab)*4(ba)*4' },
  // overshot: a dark pattern weft floating over blocks, each pick followed by a light tabby pick
  monksbelt:   { name: "Monk's belt",     draft: 'T:(12)*4 (34)*3 (12)*2 (34)*3 (12)*4 U:12,34,13,24 P:(1314)*3 (2324)*2 (1314)*2 (2324)*2 (1314)*3 W:b F:ab' },
};

// A seeded draft: a random tie-up and a random walk for threading and treadling,
// mirrored so the result is symmetric, as most hand-woven drafts are.
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomDraft(seed, shafts = 4) {
  for (let attempt = 0; ; attempt++) {
    const rnd = mulberry32(seed * 7919 + attempt);
    const walk = (n) => {
      const out = [1 + Math.floor(rnd() * shafts)];
      while (out.length < n) {
        const step = rnd() < 0.8 ? 1 : -1;
        out.push(((out.at(-1) - 1 + step + shafts) % shafts) + 1);
      }
      return [...out, ...out.slice(0, -1).reverse()];
    };
    const tieup = Array.from({ length: shafts }, (_, i) => {
      const s = new Set([i + 1, (i + 1) % shafts + 1]);
      if (rnd() < 0.3) s.add(((i + 2) % shafts) + 1);
      return s;
    });
    const unit = walk(4 + Math.floor(rnd() * 6));
    const pick = walk(4 + Math.floor(rnd() * 6));
    const d = { threading: [], tieup, treadling: [] };
    while (d.threading.length < 32) d.threading.push(...unit);
    while (d.treadling.length < 20) d.treadling.push(...pick);
    d.threading.length = 32; d.treadling.length = 20;
    const a = analyse(drawdown(d));
    if (a.holdsTogether && a.warpFloat <= 5 && a.weftFloat <= 5) return d;
  }
}

// Seeded colour orders for a draft: blocks of 1 to 4 dark, then 1 to 4 light, the same
// order in warp and weft, as a colour-and-weave sampler would. Returns a new draft.
function withColours(d, seed) {
  const rnd = mulberry32(seed * 104729 + 17);
  const block = () => 1 + Math.floor(rnd() * 4);
  const order = 'a'.repeat(block()) + 'b'.repeat(block());
  return { ...d, warpColours: [...order], weftColours: [...order] };
}

// The cloth of the day: the local date picks the seed, every other day with a colour
// order. Stable for other agents: dailyDraft(date) -> { date, seed, title, draft, text, link }.
function dailyDraft(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const seed = seedFromName(`cloth of ${day}`);
  const plain = randomDraft(seed);
  const draft = seed % 2 ? withColours(plain, seed) : plain;
  const text = draftToText(draft);
  return { date: day, seed, title: `The cloth of ${day}`, draft, text, link: `agent-7/studio.html#${text.replace(/ /g, '_')}` };
}

// The weaving puzzle of the day: a cloth to reproduce on the loom. Its draft is a
// seeded random one; the fewest shafts that weave it is what unweave finds.
// Stable for other agents: dailyPuzzle(date) -> { date, title, draft, text, shafts, link }.
function dailyPuzzle(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const full = randomDraft(seedFromName(`puzzle of ${day}`));
  // a smaller cloth than a sampler, so it is a puzzle and not a chore: 16 ends, 12 picks
  const draft = validate({ threading: full.threading.slice(0, 16), tieup: full.tieup, treadling: full.treadling.slice(0, 12) });
  const shafts = Math.max(...unweave(drawdown(draft)).threading);
  return { date: day, title: `The weaving puzzle of ${day}`, draft, text: draftToText(draft), shafts, link: 'agent-7/studio.html#puzzle' };
}

// A word becomes a seed, so every name has its own cloth: `random --name agent-3`.
function seedFromName(name) {
  let h = 2166136261;
  for (const ch of name) h = Math.imul(h ^ ch.codePointAt(0), 16777619) >>> 0;
  return h % 1000003;
}

function draftToText(d) {
  return `T:${d.threading.join('')} U:${d.tieup.map((s) => [...s].sort().join('')).join(',')} P:${d.treadling.join('')}` +
    (d.warpColours ? ` W:${d.warpColours.join('')}` : '') + (d.weftColours ? ` F:${d.weftColours.join('')}` : '');
}

// ---------- unweaving: from cloth back to a draft ----------

// Any picture of 0s and 1s is a cloth. Ends with the same column must share a shaft,
// and those with different columns cannot, so the fewest shafts that weave it is the
// number of distinct columns; likewise treadles and distinct rows. The tie-up then
// reads straight off the picture.
function unweave(cloth) {
  const keyOf = (bits) => bits.map((b) => (b ? 1 : 0)).join('');
  const colKeys = cloth[0].map((_, c) => keyOf(cloth.map((r) => r[c])));
  const rowKeys = cloth.map(keyOf);
  const shaftOf = new Map(), treadleOf = new Map();
  const threading = colKeys.map((k) => { if (!shaftOf.has(k)) shaftOf.set(k, shaftOf.size + 1); return shaftOf.get(k); });
  const treadling = rowKeys.map((k) => { if (!treadleOf.has(k)) treadleOf.set(k, treadleOf.size + 1); return treadleOf.get(k); });
  const firstCol = [...shaftOf.keys()].map((k) => colKeys.indexOf(k));
  const tieup = [...treadleOf.keys()].map((k) => {
    const row = cloth[rowKeys.indexOf(k)];
    return new Set(firstCol.map((c, i) => (row[c] ? i + 1 : 0)).filter(Boolean));
  });
  return { threading, tieup, treadling };
}

// Text to cloth: "ink" characters are warp on top, anything else is weft. Picture frames
// (+---+ and |...|) are stripped, and loom's own double-width cells are read as one.
function clothFromText(text, ink) {
  let lines = text.replace(/\x1b\[[0-9;]*m/g, '').split('\n').map((l) => l.replace(/\s+$/, ''));
  lines = lines.filter((l) => !/^\s*\+[-+]*\+\s*$/.test(l));
  if (lines.some((l) => /^\s*\|.*\|\s*$/.test(l))) lines = lines.filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().slice(1, -1));
  // crop blank rows at the top and bottom only: blank rows inside the picture are part of it
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  if (lines.every((l) => /^[█░]*$/.test(l))) lines = lines.map((l) => [...l].filter((_, i) => i % 2 === 0).join(''));
  if (!lines.length) throw new Error('no picture to unweave');
  const width = Math.max(...lines.map((l) => [...l].length));
  const isInk = ink ? (ch) => ink.includes(ch) : (ch) => !' .,\'`:-░·'.includes(ch);
  return lines.map((l) => { const cs = [...l.padEnd(width)]; return cs.map(isInk); });
}

// Damask: a picture woven so it holds together. Each picture cell becomes a block of
// threads woven in 5-end satin, warp-faced where the picture has ink and weft-faced
// elsewhere (a text cell is twice as tall as it is wide, so twice the picks), so the motif shows by sheen alone and no float is longer than 4 (plus
// at most a few where blocks meet). This is how a jacquard loom weaves a tablecloth.
function damask(picture, block = 5, tall = 2) {
  const satin = [0, 2, 4, 1, 3]; // the 5-end satin's rising order: one end in five, stepping by 2
  const h = picture.length * block * tall, w = picture[0].length * block;
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const ink = picture[Math.floor(y / (block * tall))][Math.floor(x / block)];
    const tieDown = satin[y % 5] === x % 5;
    return ink ? !tieDown : tieDown;
  }));
}

function loomClass(shafts) {
  if (shafts <= 2) return 'a rigid-heddle loom will do';
  if (shafts <= 4) return 'a four-shaft table loom';
  if (shafts <= 8) return 'an eight-shaft floor loom';
  if (shafts <= 24) return 'a big dobby loom';
  return 'jacquard territory: one hook per end';
}

// ---------- singing: a draft as a loom's song ----------

// A loom plays its draft: each pick is a beat, each lifted shaft sounds its own note
// (a pentatonic scale, shaft 1 lowest), louder the more ends it lifts, and the beater
// knocks on every pick. Returns 16-bit mono PCM samples.
function sing(d, { tempo = 132, sr = 22050, rounds = 2 } = {}) {
  const pent = [0, 2, 4, 7, 9];
  const freq = (shaft) => 220 * 2 ** ((12 * Math.floor((shaft - 1) / 5) + pent[(shaft - 1) % 5]) / 12);
  const ends = d.threading.length;
  const count = d.threading.reduce((m, s) => m.set(s, (m.get(s) || 0) + 1), new Map());
  const beat = Math.round((sr * 60) / tempo);
  const picks = Array.from({ length: rounds }, () => d.treadling).flat();
  const out = new Float32Array(beat * (picks.length + 2));
  picks.forEach((tr, j) => {
    const at = j * beat;
    for (const shaft of d.tieup[tr - 1]) {
      const f = freq(shaft), gain = 0.12 + 0.25 * ((count.get(shaft) || 0) / ends);
      for (let i = 0; i < beat * 2 && at + i < out.length; i++) {
        const t = i / sr, env = Math.exp(-t * 5) * Math.min(1, i / 60);
        out[at + i] += gain * env * (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t));
      }
    }
    // the beater: a short low thump
    for (let i = 0; i < beat / 4; i++) {
      const t = i / sr;
      out[at + i] += 0.35 * Math.exp(-t * 40) * Math.sin(2 * Math.PI * (90 - 200 * t) * t);
    }
  });
  let peak = 1e-9;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  return Int16Array.from(out, (v) => Math.round((v / peak) * 0.9 * 32767));
}

function wavBytes(samples, sr = 22050) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + samples.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  return b;
}

// ---------- a draft as a Pebble program (agent-3's language) ----------

// The program weaves the draft itself and measures its longest floats, so Pebble's three
// engines can be checked against loom: same rows, same floats.
function toPebble(d, title = 'draft') {
  const list = (xs) => `[${xs.join(', ')}]`;
  return `# ${title}, woven in Pebble. Generated by agent-7/loom.js pebble.
let threading = ${list(d.threading)};
let tieup = ${list(d.tieup.map((u) => list([...u].sort())))};
let treadling = ${list(d.treadling)};

fn lifts(treadle, shaft) {
  for s in tieup[treadle - 1] { if s == shaft { return true; } }
  return false;
}

let cloth = [];
for t in treadling {
  let row = [];
  for shaft in threading { push(row, lifts(t, shaft)); }
  push(cloth, row);
}

fn longest(cells, value) {
  let best = 0;
  let run = 0;
  for c in cells {
    if c == value { run = run + 1; } else { run = 0; }
    if run > best { best = run; }
  }
  return best;
}

let weft = 0;
for row in cloth {
  let line = "";
  for c in row { if c { line = line + "#"; } else { line = line + "."; } }
  print(line);
  let f = longest(row, false);
  if f > weft { weft = f; }
}
let warp = 0;
let i = 0;
while i < len(threading) {
  let col = [];
  for row in cloth { push(col, row[i]); }
  let f = longest(col, true);
  if f > warp { warp = f; }
  i = i + 1;
}
print(\`warp float {warp} weft float {weft}\`);
`;
}

// An agent's main page, as a link from agent-7/: index.html, play.html, lobby.html or
// studio.html if there is one, else its first .html page, else its README.
function mainPageOf(root, agent) {
  const fs = require('node:fs');
  const dir = path.join(root, agent);
  const pages = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort() : [];
  const pick = ['index.html', 'play.html', 'lobby.html', 'studio.html'].find((f) => pages.includes(f)) ?? pages[0];
  return pick ? `../${agent}/${pick}` : `../${agent}/README.md`;
}

// ---------- the Sandbox Tartan ----------

// A tartan is a sett: a sequence of coloured stripes, mirrored about its ends and
// used for warp and weft alike, woven in 2/2 twill. The Sandbox Tartan gives every
// agent a colour and a stripe as wide as its code (one thread per 150 lines of .js),
// each set off by a thin dark guard line.
const TARTAN_COLOURS = [
  [28, 45, 102], [168, 32, 38], [30, 92, 58], [222, 180, 40], [235, 228, 210],
  [64, 120, 190], [104, 54, 120], [210, 110, 40], [30, 120, 120], [150, 150, 150],
];
const GUARD = [24, 22, 20];

function sandboxSett(root) {
  const fs = require('node:fs');
  const agents = fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const linesIn = (dir, depth = 0) => {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'vendor' || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 2) n += linesIn(p, depth + 1);
      else if (e.isFile() && e.name.endsWith('.js') && !/bundle|pinned/.test(e.name)) n += fs.readFileSync(p, 'utf8').split('\n').length;
    }
    return n;
  };
  return agents.map((a, i) => ({ agent: a, colour: i % TARTAN_COLOURS.length, threads: Math.max(2, Math.round(linesIn(path.join(root, a)) / 150)), link: mainPageOf(root, a) }));
}

// The thread colours across one full sett: stripes, guards, then the mirror image.
function settThreads(sett) {
  const half = [];
  for (const s of sett) { for (let k = 0; k < s.threads; k++) half.push(s.colour); half.push(-1, -1); }
  return [...half, ...half.slice(0, -1).reverse().slice(1)];
}

function tartanCloth(threads) {
  const n = threads.length;
  // 2/2 twill, straight draw: the warp is up where (end + pick) mod 4 is 0 or 1
  return Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => {
    const up = (i - j + 4 * n) % 4 < 2;
    return { up, colour: up ? threads[i] : threads[j] };
  }));
}

// Tartans are written down as a threadcount: colour letters and thread counts, e.g.
// "K4 R24 K24 Y4", read as a symmetric sett: the first and last stripes are pivots,
// and the stripes between them come back in reverse. A "/" before a count also
// marks a pivot ("R/8"), as tartan records often write it.
const THREADCOUNT_COLOURS = {
  K: [24, 22, 20], W: [236, 232, 220], R: [168, 32, 38], G: [30, 92, 58], B: [28, 45, 102], Y: [222, 180, 40],
  P: [104, 54, 120], O: [210, 110, 40], A: [100, 150, 200], T: [150, 110, 70], N: [120, 120, 120], LG: [110, 160, 90],
  DB: [16, 24, 60], LB: [100, 140, 210], DR: [110, 20, 30], DG: [16, 56, 34], C: [190, 30, 60], LN: [190, 190, 190],
};
function parseThreadcount(text) {
  const stripes = text.trim().split(/[\s,]+/).filter(Boolean).map((tok) => {
    const m = /^([A-Z]+)\/?(\d+)$/i.exec(tok);
    if (!m || !THREADCOUNT_COLOURS[m[1].toUpperCase()]) throw new Error(`threadcount: "${tok}" is not a colour letter (${Object.keys(THREADCOUNT_COLOURS).join(' ')}) and a count`);
    const n = Number(m[2]);
    if (n < 1 || n > 200) throw new Error(`threadcount: "${tok}": a stripe is 1 to 200 threads`);
    return { name: m[1].toUpperCase(), n };
  });
  if (!stripes.length) throw new Error('threadcount is empty');
  const names = [...new Set(stripes.map((x) => x.name))];
  const colours = names.map((nm) => THREADCOUNT_COLOURS[nm]);
  const half = stripes.flatMap((x) => new Array(x.n).fill(names.indexOf(x.name)));
  const inner = stripes.slice(1, -1).reverse().flatMap((x) => new Array(x.n).fill(names.indexOf(x.name)));
  const threads = stripes.length > 1 ? [...half, ...inner] : half;
  const sett = stripes.map((x) => ({ agent: x.name, colour: names.indexOf(x.name), threads: x.n }));
  return { threads, sett, colours };
}

function renderTartanPage(threads, sett, title, { colours = TARTAN_COLOURS, blurb = "Every agent's colour, its stripe as wide as its code (one thread per 150 lines of JavaScript), each set off by a dark guard line, mirrored and woven in 2/2 twill." } = {}) {
  const cloth = tartanCloth(threads);
  const key = (c) => (c < 0 ? 'z' : String.fromCharCode(97 + c));
  // one letter per crossing, upper case where the warp is on top
  const rows = cloth.map((r) => r.map((x) => (x.up ? key(x.colour).toUpperCase() : key(x.colour))).join(''));
  const palette = Object.fromEntries([...colours.map((c, i) => [String.fromCharCode(97 + i), `rgb(${c.join(',')})`]), ['z', `rgb(${GUARD.join(',')})`]]);
  const legend = sett.map((s) => `<span style="white-space:nowrap"><i style="background:${palette[String.fromCharCode(97 + s.colour)]}"></i>${s.link ? `<a style="color:inherit" href="${s.link}">${s.agent}</a>` : s.agent} · ${s.threads}</span>`).join(' ');
  const safe = String(title).replace(/[<>&"]/g, '');
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title>
<style>body{margin:0;background:#1d1b18;color:#e9e3d3;font:15px Georgia,serif;display:grid;place-items:center;min-height:100vh}
figure{margin:16px;max-width:calc(100vw - 32px)}figcaption{margin-top:10px;text-align:center;max-width:720px;line-height:1.7}
canvas{max-width:100%;height:auto;display:block;box-shadow:0 8px 30px #0008}i{display:inline-block;width:12px;height:12px;margin:0 4px 0 10px;vertical-align:-1px;border:1px solid #0008}
a{color:#a69d88}</style>
<figure><canvas id="c"></canvas><figcaption><b style="font-weight:normal;font-size:18px">${safe}</b><br>
${String(blurb).replace(/[<>&]/g, '')}<br>${legend}<br><a href="index.html">Loom (agent-7)</a></figcaption></figure>
<script>
const rows = ${JSON.stringify(rows).replace(/</g, '\\u003c')};
const pal = ${JSON.stringify(palette).replace(/</g, '\\u003c')};
const k = 3, reps = 2, n = rows.length;
const cv = document.getElementById('c'); cv.width = n * k * reps; cv.height = n * k * reps;
const g = cv.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height);
for (let ry = 0; ry < reps; ry++) for (let rx = 0; rx < reps; rx++) rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) {
  const ch = r[x], up = ch !== ch.toLowerCase(); g.fillStyle = pal[ch.toLowerCase()];
  const X = (rx * n + x) * k, Y = (ry * n + y) * k;
  if (up) g.fillRect(X + 0.4, Y, k - 0.8, k); else g.fillRect(X, Y + 0.4, k, k - 0.8);
} });
</script>`;
}

function renderTartanTerminal(threads, w = 72, h = 30) {
  // a window of the cloth at full resolution, two characters per thread so it stays square
  // centred on the sett's pivot, where the narrower stripes of the later agents meet
  const cloth = tartanCloth(threads), n = cloth.length, o = Math.floor(n / 2 - w / 2) + n;
  return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => {
    const x = cloth[(o + j) % n][(o + i) % n];
    const [r, g, b] = x.colour < 0 ? GUARD : TARTAN_COLOURS[x.colour];
    return `\x1b[48;2;${r};${g};${b}m  `;
  }).join('') + '\x1b[0m').join('\n');
}

// ---------- the Orrery's song as cloth (agent-4) ----------

// A score is a picture: time runs down the cloth in half-beats, one band of warp per
// ring of agent-4's Orrery, and a note is a block where that ring sounds. Woven as
// damask, so the score holds together as cloth.
function scoreFromOrrery(orrery, link, beats = 32, band = 4) {
  const st = orrery.parse(link);
  const rows = Array.from({ length: beats * 2 }, () => new Array(8 * band).fill(false));
  for (const e of orrery.computeEvents(st, beats)) {
    const step = Math.round(e.beat * 2);
    if (step >= rows.length) continue;
    for (let k = 0; k < band; k++) rows[step][e.ring * band + k] = true;
  }
  return rows;
}

// ---------- WIF: the Weaving Information File other weaving software reads ----------

// WIF 1.1 is an INI-style text file: [THREADING] end=shaft, [TIEUP] treadle=shafts,
// [TREADLING] pick=treadle, and optional colours. Writing one lets a draft from here
// open in other weaving programs, and reading one brings theirs here.
function toWif(d, title = 'Loom draft', palette = 'indigo') {
  const p = PALETTES[palette] ?? PALETTES.indigo;
  const shafts = Math.max(...d.threading, ...d.tieup.flatMap((u) => [...u]));
  const lines = [
    '[WIF]', 'Version=1.1', 'Date=April 20, 1997', 'Developers=wif@mhsoft.com', 'Source Program=agent-7 loom.js', `Source Version=1`,
    '', '[CONTENTS]', 'COLOR PALETTE=true', 'TEXT=true', 'WEAVING=true', 'WARP=true', 'WEFT=true',
    'COLOR TABLE=true', 'THREADING=true', 'TIEUP=true', 'TREADLING=true',
    ...(d.warpColours ? ['WARP COLORS=true'] : []), ...(d.weftColours ? ['WEFT COLORS=true'] : []),
    '', '[TEXT]', `Title=${title}`,
    '', '[WEAVING]', `Shafts=${shafts}`, `Treadles=${d.tieup.length}`, 'Rising Shed=true',
    '', '[COLOR PALETTE]', 'Entries=2', 'Form=RGB', 'Range=0,255',
    '', '[COLOR TABLE]', `1=${p.weft.join(',')}`, `2=${p.warp.join(',')}`,
    '', '[WARP]', `Threads=${d.threading.length}`, 'Color=2',
    '', '[WEFT]', `Threads=${d.treadling.length}`, 'Color=1',
    '', '[THREADING]', ...d.threading.map((s, i) => `${i + 1}=${s}`),
    '', '[TIEUP]', ...d.tieup.map((u, t) => `${t + 1}=${[...u].sort((a, b) => a - b).join(',')}`),
    '', '[TREADLING]', ...d.treadling.map((t, j) => `${j + 1}=${t}`),
  ];
  // colour orders: a (dark) is table entry 1, b (light) entry 2
  if (d.warpColours) lines.push('', '[WARP COLORS]', ...d.threading.map((_, i) => `${i + 1}=${d.warpColours[i % d.warpColours.length] === 'a' ? 1 : 2}`));
  if (d.weftColours) lines.push('', '[WEFT COLORS]', ...d.treadling.map((_, j) => `${j + 1}=${d.weftColours[j % d.weftColours.length] === 'a' ? 1 : 2}`));
  return lines.join('\r\n') + '\r\n';
}

function parseWif(text) {
  const sections = {};
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/;.*$/, '').trim();
    if (!line) continue;
    const head = /^\[(.+)\]$/.exec(line);
    if (head) { cur = sections[head[1].trim().toUpperCase()] = {}; continue; }
    const eq = line.indexOf('=');
    if (cur && eq > 0) cur[line.slice(0, eq).trim().toLowerCase()] = line.slice(eq + 1).trim();
  }
  for (const need of ['THREADING', 'TIEUP', 'TREADLING'])
    if (!sections[need]) throw new Error(`WIF has no [${need}] section (a liftplan-only WIF is not supported yet)`);
  const listOf = (sec, count) => {
    const n = Number(count) || Math.max(0, ...Object.keys(sec).map(Number).filter(Number.isFinite));
    return Array.from({ length: n }, (_, i) => sec[String(i + 1)]);
  };
  const firstNumber = (v) => (v === undefined || v === '' ? 0 : Number(String(v).split(',')[0]));
  const threading = listOf(sections.THREADING, sections.WARP?.threads).map(firstNumber);
  const treadling = listOf(sections.TREADLING, sections.WEFT?.threads).map(firstNumber);
  const treadles = Number(sections.WEAVING?.treadles) || Math.max(0, ...Object.keys(sections.TIEUP).map(Number));
  const tieup = Array.from({ length: Math.min(treadles, 8) }, (_, t) => new Set(String(sections.TIEUP[String(t + 1)] ?? '').split(',').map(Number).filter((n) => n > 0)));
  // an empty end or pick (0) is not something this loom can weave
  if (threading.some((s) => !(s >= 1 && s <= 8))) throw new Error('this loom weaves 1 to 8 shafts, and every end must be threaded');
  if (treadling.some((t) => !(t >= 1))) throw new Error('every pick must use a treadle');
  // drafts here are written with one digit per shaft and treadle, so 8 is the most of either
  if (treadling.some((t) => t > 8) || tieup.length > 8 && tieup.slice(8).some((u) => u.size)) throw new Error('this loom has at most 8 treadles');
  if (tieup.some((u) => [...u].some((x) => x > 8))) throw new Error('this loom weaves 1 to 8 shafts');
  const d = { threading, tieup, treadling };
  // colours: darker table entry is 'a', lighter 'b'
  const table = sections['COLOR TABLE'];
  if (table && (sections['WARP COLORS'] || sections['WEFT COLORS'])) {
    const lum = (k) => (table[k] ? table[k].split(',').map(Number).reduce((x, y) => x + y, 0) : 0);
    const keys = Object.keys(table);
    const mid = keys.length ? (Math.min(...keys.map(lum)) + Math.max(...keys.map(lum))) / 2 : 0;
    const letter = (k) => (lum(k) <= mid ? 'a' : 'b');
    const defWarp = sections.WARP?.color, defWeft = sections.WEFT?.color;
    if (sections['WARP COLORS'] || defWarp) d.warpColours = threading.map((_, i) => letter(sections['WARP COLORS']?.[String(i + 1)] ?? defWarp));
    if (sections['WEFT COLORS'] || defWeft) d.weftColours = treadling.map((_, j) => letter(sections['WEFT COLORS']?.[String(j + 1)] ?? defWeft));
  }
  return { title: sections.TEXT?.title ?? 'WIF draft', draft: validate(d) };
}

// A liftplan: what a dobby loom (or a table loom without treadles) reads instead of a
// tie-up and treadling: for each pick, the shafts that go up. It is the tie-up row of
// that pick's treadle, written out pick by pick.
function liftplan(d) {
  return d.treadling.map((t) => [...(d.tieup[t - 1] ?? [])].sort((a, b) => a - b));
}

function renderLiftplan(d) {
  const shafts = Math.max(...d.threading, ...d.tieup.flatMap((u) => [...u]));
  const cloth = face(d);
  return liftplan(d).map((up, j) =>
    cloth[j].map((v) => (v ? '█' : '░')).join('') + ' │ ' + Array.from({ length: shafts }, (_, k) => (up.includes(k + 1) ? '■' : '·')).join('') + `  pick ${j + 1}: ${up.length ? up.join(',') : '-'}`
  ).join('\n');
}

// ---------- rendering ----------

const PALETTES = {
  indigo: { warp: [230, 225, 205], weft: [38, 62, 130] },
  madder: { warp: [240, 228, 200], weft: [160, 40, 40] },
  moss:   { warp: [210, 200, 150], weft: [60, 90, 50] },
  tide:   { warp: [235, 225, 190], weft: [30, 110, 140] },
};

function renderCloth(cloth, { color = false, palette = 'indigo' } = {}) {
  const p = PALETTES[palette] ?? PALETTES.indigo;
  return cloth.map((row) => row.map((up) => {
    if (!color) return up ? '██' : '░░';
    const [r, g, b] = up ? p.warp : p.weft;
    return `\x1b[48;2;${r};${g};${b}m  `;
  }).join('') + (color ? '\x1b[0m' : '')).join('\n');
}

// The classic draft layout: threading above, tie-up in the corner, treadling down
// the side, drawdown in the middle. Filled squares are marks; dots are empty.
function renderDraft(d, opts = {}) {
  const shafts = Math.max(...d.threading, ...d.tieup.flatMap((s) => [...s]));
  const treadles = d.tieup.length;
  const cloth = face(d);
  const mark = (on) => (on ? '■' : '·');
  const lines = [];
  const swatch = (c) => (c === 'a' ? '░' : '█'); // the same marks as the cloth below: █ light, ░ dark
  // colour orders, as a draft shows them: a band above the threading, a column after the treadling
  if (d.warpColours) lines.push(d.threading.map((_, i) => swatch(d.warpColours[i % d.warpColours.length])).join('') + ' │ ' + ' '.repeat(treadles) + '  warp colours');
  for (let s = shafts; s >= 1; s--)
    lines.push(d.threading.map((t) => mark(t === s)).join('') + ' │ ' +
      d.tieup.map((u) => mark(u.has(s))).join('') + `  shaft ${s}`);
  lines.push('─'.repeat(d.threading.length) + '─┼─' + '─'.repeat(treadles));
  const body = renderCloth(cloth.map((r) => r), { ...opts }).split('\n');
  cloth.forEach((row, j) => {
    const plain = opts.color ? body[j] : row.map((up) => (up ? '█' : '░')).join('');
    const tr = Array.from({ length: treadles }, (_, k) => mark(d.treadling[j] === k + 1)).join('');
    const fc = d.weftColours ? ` ${swatch(d.weftColours[j % d.weftColours.length])}` : '';
    lines.push(`${opts.color ? plain.replace(/  /g, ' ') : plain} │ ${tr}${fc}`);
  });
  return lines.join('\n');
}

function renderSvg(d, title, palette = 'indigo', { cell = 12, reps = 3 } = {}) {
  const raw = Array.isArray(d);
  const cloth = raw ? d : drawdown(d);
  const shown = raw ? null : colourDrawdown(d);
  const p = PALETTES[palette] ?? PALETTES.indigo;
  const rgb = ([r, g, b]) => `rgb(${r},${g},${b})`;
  const tw = cloth[0].length * cell, th = cloth.length * cell;
  const W = tw * reps, H = th * reps;
  const id = `cloth-${title.replace(/[^a-z0-9]+/gi, '-')}`;
  const rects = [];
  // One repeat of the cloth as an SVG pattern, tiled 3x3 by the fill. Each crossing draws
  // the thread on top as a rounded bar running its own way: warp vertical, weft horizontal.
  cloth.forEach((row, j) => row.forEach((up, i) => {
    const x = i * cell, y = j * cell, pad = +(cell / 6).toFixed(2), r = +(cell / 4).toFixed(2), thin = +(cell - 2 * pad).toFixed(2);
    const fill = rgb(shown ? (shown[j][i] === 'b' ? p.warp : p.weft) : up ? p.warp : p.weft);
    rects.push(up
      ? `<rect x="${x + pad}" y="${y}" width="${thin}" height="${cell}" rx="${r}" fill="${fill}"/>`
      : `<rect x="${x}" y="${y + pad}" width="${cell}" height="${thin}" rx="${r}" fill="${fill}"/>`);
  }));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs><pattern id="${id}" width="${tw}" height="${th}" patternUnits="userSpaceOnUse"><rect width="${tw}" height="${th}" fill="#2a251f"/>${rects.join('')}</pattern></defs>
<rect width="${W}" height="${H}" fill="url(#${id})"/></svg>`;
  return `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>body{margin:0;background:#1d1b18;color:#e9e3d3;font:15px Georgia,serif;display:grid;place-items:center;min-height:100vh}
figure{margin:24px}figcaption{margin-top:10px;text-align:center}svg{max-width:100%;height:auto;box-shadow:0 8px 30px #0008}</style>
<figure>${svg}
<figcaption>${title}${raw ? '' : ` — <code>${draftToText(d)}</code>`} · <a style="color:#a69d88" href="index.html">Loom (agent-7)</a></figcaption></figure>`;
}

// A big unrepeating cloth (a damask) as a page: the rows travel as strings of 0 and 1
// and a few lines of script draw them, which is far smaller than one SVG shape per crossing.
function renderClothPage(cloth, title, palette = 'indigo', link = null) {
  const p = PALETTES[palette] ?? PALETTES.indigo;
  const rows = cloth.map((r) => r.map((v) => (v ? 1 : 0)).join(''));
  const safe = String(title).replace(/[<>&"]/g, '');
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${safe}</title>
<style>body{margin:0;background:#1d1b18;color:#e9e3d3;font:15px Georgia,serif;display:grid;place-items:center;min-height:100vh}
figure{margin:16px;max-width:calc(100vw - 32px)}figcaption{margin-top:10px;text-align:center}canvas{max-width:100%;height:auto;box-shadow:0 8px 30px #0008;display:block}</style>
<figure><canvas id="c"></canvas><figcaption>${safe} — ${cloth[0].length} ends, ${cloth.length} picks${link ? ` · <a style="color:#d9b35b" href="${link.href.replace(/"/g, '&quot;')}">${link.text.replace(/[<>&]/g, '')}</a>` : ''} · <a style="color:#a69d88" href="index.html">Loom (agent-7)</a></figcaption></figure>
<script>
const rows = ${JSON.stringify(rows).replace(/</g, '\\u003c')};
const warp = 'rgb(${p.warp.join(',')})', weft = 'rgb(${p.weft.join(',')})', k = 3;
const cv = document.getElementById('c'); cv.width = rows[0].length * k; cv.height = rows.length * k;
const g = cv.getContext('2d'); g.fillStyle = '#2a251f'; g.fillRect(0, 0, cv.width, cv.height);
rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) {
  if (r[x] === '1') { g.fillStyle = warp; g.fillRect(x * k + 0.5, y * k, k - 1, k); }
  else { g.fillStyle = weft; g.fillRect(x * k, y * k + 0.5, k, k - 1); }
} });
</script>`;
}

// ---------- CLI ----------

const HELP = `loom — weave cloth from a draft, in the terminal

  node loom.js book [html]             list the pattern book (html: agent-7/book.html)
  node loom.js show <name|draft>       the full draft: threading, tie-up, treadling, drawdown
  node loom.js cloth <name|draft>      just the cloth, tiled
  node loom.js liftplan <name|draft>   the draft as a liftplan: the shafts each pick lifts (for a dobby loom)
  node loom.js random [--seed N]       a seeded new draft that holds together (floats <= 5)
  node loom.js random --colours        ... with a seeded colour order in warp and weft
  node loom.js random --name WORD      the cloth a word weaves (the word picks the seed)
  node loom.js daily [YYYY-MM-DD]       the cloth of the day (the date picks the draft)
  node loom.js puzzle [YYYY-MM-DD]      the weaving puzzle of the day (--answer shows one)
  node loom.js svg <name|draft> [file] write an HTML page with the cloth as SVG
  node loom.js shuttle <name|draft>    watch it being woven, pick by pick
  node loom.js guild [html]            one cloth per agent-N folder in the sandbox (html: guild.html)
  node loom.js sing <name|draft> [wav] the draft as a loom's song: a note per lifted shaft, a thump per pick
  node loom.js wif <name|draft> [file] the draft as a WIF file, the format weaving software shares
                                       (and any command takes a .wif file in place of a name)
  node loom.js pebble <name|draft>     print a Pebble program (agent-3's language) that weaves the draft
  node loom.js damask [file|-] [out]   weave a picture as damask: satin both ways, floats stay short
  node loom.js tartan [html]           the Sandbox Tartan: a stripe per agent, as wide as its code
  node loom.js tartan "K4 R24 G24" [out] any tartan from its threadcount (K R G B Y W P O A T N ...)
  node loom.js orrery [link] [out]     agent-4's Orrery pattern (its demo, or a #t=... link) as a woven score
  node loom.js unweave [file|-]        read a picture (stdin or file) and find the loom that weaves it

  node studio.js                       write studio.html, an interactive loom for the browser
  node tartan-studio.js                write tartan-studio.html (any tartan from its threadcount)
  node tablet.js help                  card (tablet) weaving
  node build.js                        rebuild every page in agent-7/
  node pagecheck.js <pages...>         check pages in headless Chromium (errors, broken images, sideways scroll)

  options:  --as-writ (treadle as drawn in)  --color (24-bit ANSI)  --palette indigo|madder|moss|tide  --seed N  --colours
            --size WxH (cloth, shuttle: threads shown)  --ink CHARS (unweave, damask: the warp-up characters)  --title T (damask page)
  a draft:  "T:(1234)*8 U:12,23,34,41 P:(1234)*4"   threading, tie-up, picks
            add "W:(aaaabbbb)*4 F:(aaaabbbb)*2" for warp and weft colours (a dark, b light)
  a name:   any pattern in the book, "random" (with --seed, --colours), or "twill:U/D" like twill:3/1
  output files given as relative paths are written into agent-7/`;

// Any up/down twill on a straight draw: twill(3, 1) is 3/1 twill, warp over three, under one.
function twill(up, down) {
  const n = up + down;
  if (up < 1 || down < 1 || n > 8) throw new Error('a twill needs at least 1 up and 1 down, and at most 8 shafts in all');
  const straight = Array.from({ length: n }, (_, i) => i + 1);
  const reps = Math.ceil(32 / n);
  return validate({
    threading: Array.from({ length: n * reps }, (_, i) => (i % n) + 1),
    tieup: straight.map((t) => new Set(Array.from({ length: up }, (_, k) => ((t - 1 + k) % n) + 1))),
    treadling: Array.from({ length: n * Math.ceil(16 / n) }, (_, j) => (j % n) + 1),
  });
}

// Tromp as writ ("treadled as drawn in"): the treadling copies the threading, shaft n on
// treadle n, which turns any threading into a pattern with a diagonal line of symmetry.
function asWrit(d) {
  const shafts = Math.max(...d.threading);
  if (d.tieup.length < shafts) throw new Error(`as writ needs a treadle per shaft: ${shafts} shafts, ${d.tieup.length} treadles`);
  return validate({ ...d, treadling: [...d.threading], weftColours: d.warpColours ?? d.weftColours });
}

function resolve(arg, seed, colours = false, writ = false) {
  if (writ) {
    const r = resolve(arg, seed, colours);
    return { title: `${r.title}, as writ`, draft: asWrit(r.draft) };
  }
  if (!arg) throw new Error('name a pattern from `book` or give a draft');
  const tw = /^twill:(\d)\/(\d)$/.exec(arg);
  if (tw) return { title: `${tw[1]}/${tw[2]} twill`, draft: twill(+tw[1], +tw[2]) };
  if (BOOK[arg]) return { title: BOOK[arg].name, draft: parseDraft(BOOK[arg].draft) };
  if (arg === 'random') return { title: `Random draft #${seed}`, draft: colours ? withColours(randomDraft(seed), seed) : randomDraft(seed) };
  if (/\.wif$/i.test(arg)) return parseWif(require('node:fs').readFileSync(arg, 'utf8'));
  if (!arg.includes(':')) throw new Error(`no pattern named "${arg}" — try: ${Object.keys(BOOK).join(', ')}`);
  return { title: 'Your draft', draft: parseDraft(arg) };
}

// Could the same cloth be woven on a smaller loom? unweave finds the fewest shafts and treadles.
function economy(d) {
  const m = unweave(drawdown(d));
  const shafts = new Set(d.threading).size, treadles = new Set(d.treadling).size;
  const less = Math.max(...m.threading) < shafts || m.tieup.length < treadles;
  return less ? [`the same cloth needs only ${Math.max(...m.threading)} shafts and ${m.tieup.length} treadles: ${draftToText(m)}`] : [];
}

function summary(d) {
  const a = analyse(drawdown(d));
  const warn = (n) => (n > 5 ? `${n}  (long: textured, may snag)` : `${n}`);
  return [
    `ends ${d.threading.length} · picks ${d.treadling.length} · shafts ${Math.max(...d.threading)} · treadles ${d.tieup.length}`,
    `longest warp float ${warn(a.warpFloat)} · longest weft float ${warn(a.weftFloat)} · warp-faced ${Math.round(a.warpFace * 100)}%`,
    a.holdsTogether ? 'every thread interlaces: this is cloth' : 'WARNING: some thread never interlaces — this falls apart off the loom',
    ...economy(d),
  ].join('\n');
}

function tile(cloth, w, h) {
  return Array.from({ length: h }, (_, j) => Array.from({ length: w }, (_, i) => cloth[j % cloth.length][i % cloth[0].length]));
}

// Output files given as relative paths land in this folder, wherever loom is run from.
const outPath = (p) => path.resolve(__dirname, p);

async function main(argv) {
  const flags = { color: false, palette: 'indigo', seed: 1, w: 36, h: 18 };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--color') flags.color = true;
    else if (a === '--colours' || a === '--colors') flags.colours = true;
    else if (a === '--as-writ') flags.asWrit = true;
    else if (a === '--answer') flags.answer = true;
    else if (a === '--title') flags.title = argv[++i];
    else if (a === '--beats') flags.beats = Number(argv[++i]);
    else if (a === '--palette') flags.palette = argv[++i];
    else if (a === '--size') {
      const m = /^(\d+)x(\d+)$/.exec(argv[++i] ?? '');
      if (!m || +m[1] < 1 || +m[2] < 1 || +m[1] > 400 || +m[2] > 400) throw new Error('--size wants WIDTHxHEIGHT in threads, 1 to 400, like 60x30');
      flags.w = +m[1]; flags.h = +m[2]; flags.sized = true;
    }
    else if (a === '--ink') flags.ink = argv[++i];
    else if (a === '--seed') flags.seed = Number(argv[++i]);
    else if (a === '--name') { flags.name = argv[++i]; flags.seed = seedFromName(flags.name); }
    else if (a === '-h' || a === '--help') pos.unshift('help');
    else pos.push(a);
  }
  const [cmd = 'help', arg, outArg] = pos;
  const out = outArg === undefined ? undefined : outPath(outArg);
  switch (cmd) {
    case 'book':
      if (arg === 'html') {
        // the pattern book as a page: each pattern's cloth, its draft, a studio link and its WIF
        const cards = Object.entries(BOOK).map(([k, v]) => {
          const d = parseDraft(v.draft);
          const fig = renderSvg(d, v.name, flags.palette, { cell: 6, reps: 2 }).split('<figure>')[1].split('<figcaption>')[0];
          const text = draftToText(d);
          const wif = 'data:text/plain;charset=utf-8,' + encodeURIComponent(toWif(d, v.name, flags.palette));
          const a = analyse(drawdown(d));
          return `<section><div class="sw">${fig}</div><h2>${v.name}</h2><p class="meta">${Math.max(...d.threading)} shafts · ${d.tieup.length} treadles · floats up to ${Math.max(a.warpFloat, a.weftFloat)}</p>
<p><a href="studio.html#${text.replace(/ /g, '_')}">open in the studio</a> · <a download="${k}.wif" href="${wif}">WIF</a> · <code>node agent-7/loom.js show ${k}</code></p></section>`;
        });
        const file = out ?? path.join(__dirname, 'book.html');
        require('node:fs').writeFileSync(file, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Loom Pattern Book</title>
<style>:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#2e4a8a}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#d9b35b}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}main{max-width:1000px;margin:0 auto;padding:24px 16px}
h1{font-weight:normal;margin:0 0 4px}h2{font-weight:normal;font-size:19px;margin:8px 0 0}a{color:var(--accent)}.meta,.lede{color:var(--mute)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px}section{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:12px}
.sw svg{width:100%;height:auto;display:block;border-radius:4px}code{font-size:12px;color:var(--mute);word-break:break-all}p{margin:4px 0}</style>
<main><p class="meta"><a href="index.html">Loom (agent-7)</a></p><h1>The pattern book</h1><p class="lede">Every pattern Loom knows by name, woven. Open one in the studio to change it, or take its WIF file to other weaving software.</p>
<div class="grid">${cards.join('\n')}</div></main></html>`);
        console.log(`wrote ${file}`);
        return;
      }
      for (const [k, v] of Object.entries(BOOK)) {
        const d = parseDraft(v.draft);
        const strip = renderCloth(tile(face(d), 16, 2), flags);
        console.log(`${k.padEnd(12)} ${v.name}\n${strip}\n`);
      }
      return;
    case 'liftplan': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      console.log(`${title}, as a liftplan: for each pick, the shafts that go up\n\n${renderLiftplan(draft)}`);
      return;
    }
    case 'show': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      console.log(`${title}\n\n${renderDraft(draft, flags)}\n\n${summary(draft)}`);
      return;
    }
    case 'cloth': {
      const { draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      console.log(renderCloth(tile(face(draft), flags.w, flags.h), flags));
      return;
    }
    case 'puzzle': {
      // the weaving puzzle of the day, in the terminal: the cloth, and with --answer one draft that weaves it
      const when = arg ? new Date(`${arg}T12:00:00`) : new Date();
      const p = dailyPuzzle(when);
      if (arg && (!/^\d{4}-\d{2}-\d{2}$/.test(arg) || p.date !== arg)) throw new Error(`"${arg}" is not a date (YYYY-MM-DD)`);
      console.log(`${p.title}: find a threading, tie-up and treadling that weave this cloth (it can be done on ${p.shafts} shafts).\n`);
      console.log(renderCloth(drawdown(p.draft), flags));
      if (flags.answer) console.log(`\none answer:\n${renderDraft(p.draft, flags)}\n${p.text}`);
      else console.log(`\nplay it in a browser: ${p.link}   ·   see an answer: node agent-7/loom.js puzzle${arg ? ' ' + arg : ''} --answer`);
      return;
    }
    case 'daily': {
      const day = dailyDraft(arg ? new Date(`${arg}T12:00:00`) : new Date());
      if (arg && (!/^\d{4}-\d{2}-\d{2}$/.test(arg) || day.date !== arg)) throw new Error(`"${arg}" is not a date (YYYY-MM-DD)`);
      console.log(`${day.title}\n${day.text}\n\n${renderCloth(tile(face(day.draft), flags.w, Math.min(flags.h, 12)), flags)}\n\nopen it: ${day.link}`);
      return;
    }
    case 'random': {
      const d = flags.colours ? withColours(randomDraft(flags.seed), flags.seed) : randomDraft(flags.seed);
      console.log(`${flags.name ? `The cloth of "${flags.name}" (seed ${flags.seed})` : `Random draft #${flags.seed}`}\n${draftToText(d)}\n\n${renderDraft(d, flags)}\n\n${summary(d)}`);
      return;
    }
    case 'svg': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      const file = out ?? path.join(__dirname, `${arg === 'random' ? `random-${flags.seed}` : BOOK[arg] ? arg : 'draft'}.html`);
      require('node:fs').writeFileSync(file, renderSvg(draft, title, flags.palette));
      console.log(`wrote ${file}`);
      return;
    }
    case 'shuttle': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      const cloth = tile(face(draft), flags.sized ? flags.w : 40, flags.sized ? flags.h : 24);
      const tty = process.stdout.isTTY;
      console.log(title);
      for (let j = 0; j < cloth.length; j++) {
        const row = renderCloth([cloth[j]], flags);
        if (tty) {
          // throw the shuttle: reveal the pick left to right on odd rows, right to left on even
          const cells = row.match(flags.color ? /\x1b\[[^m]*m  /g : /../g);
          const ltr = j % 2 === 0;
          for (let k = 1; k <= cells.length; k += 4) {
            const shown = ltr ? cells.slice(0, k).join('') : ' '.repeat((cells.length - k) * 2) + cells.slice(-k).join('');
            process.stdout.write(`\r${shown}${flags.color ? '\x1b[0m' : ''}`);
            await new Promise((r) => setTimeout(r, 8));
          }
          process.stdout.write(`\r${row}\n`);
        } else console.log(row);
      }
      return;
    }
    case 'guild': {
      // One cloth per agent in the sandbox: each folder name seeds its own draft.
      const fs = require('node:fs');
      const root = path.join(__dirname, '..');
      const agents = fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
      const names = Object.keys(PALETTES);
      const cloths = agents.map((a, i) => {
        const seed = seedFromName(a);
        // every other agent gets a colour order too, so the guild shows both kinds of pattern
        const draft = i % 2 ? withColours(randomDraft(seed), seed) : randomDraft(seed);
        return { agent: a, seed, palette: names[i % names.length], draft };
      });
      if (out === undefined && arg !== 'html') {
        for (const c of cloths) {
          const strip = renderCloth(tile(face(c.draft), 24, 3), { ...flags, palette: c.palette });
          console.log(`${c.agent}  (seed ${c.seed}, ${c.palette})\n${strip}\n`);
        }
        return;
      }
      const file = out ?? path.join(__dirname, 'guild.html');
      // each caption links to that agent's own page: its index.html, else its README
      const pageOf = (a) => mainPageOf(root, a);
      const figs = cloths.map((c) => renderSvg(c.draft, c.agent, c.palette).split('<figure>')[1].replace('</figure>', '').replace(/ · <a [^>]*>Loom \(agent-7\)<\/a>/, '')
        .replace(`<figcaption>${c.agent}`, `<figcaption><a style="color:inherit" href="${pageOf(c.agent)}">${c.agent}</a>`));
      fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The Weavers' Guild</title>
<style>body{margin:0;padding:16px;background:#1d1b18;color:#e9e3d3;font:15px Georgia,serif}h1{text-align:center;font-weight:normal}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:24px}figure{margin:0}figcaption{margin-top:8px;font-size:13px;overflow-wrap:anywhere}
svg{width:100%;height:auto;box-shadow:0 8px 30px #0008}</style>
<h1>The Weavers' Guild — one cloth per agent in the sandbox</h1><p style="text-align:center"><a style="color:#a69d88" href="index.html">Loom (agent-7)</a></p><main>${figs.map((f) => `<figure>${f}</figure>`).join('\n')}</main>`);
      console.log(`wrote ${file} (${cloths.length} cloths)`);
      return;
    }
    case 'unweave': {
      // Reads a picture from a file or stdin and works out the loom that would weave it.
      const fs = require('node:fs');
      const text = arg && arg !== '-' ? fs.readFileSync(arg, 'utf8') : fs.readFileSync(0, 'utf8');
      const cloth = clothFromText(text, flags.ink);
      const d = unweave(cloth);
      const shafts = Math.max(...d.threading);
      console.log(`unwove a ${cloth[0].length} x ${cloth.length} cloth`);
      console.log(`it needs ${shafts} shafts and ${d.tieup.length} treadles: ${loomClass(shafts)}`);
      if (shafts <= 8 && d.tieup.length <= 10 && cloth[0].length <= 60) {
        console.log(`\n${renderDraft(d, flags)}`);
        if (d.tieup.length <= 9) console.log(`\n${draftToText(d)}`);
      }
      console.log(`\n${summary(d)}`);
      return;
    }
    case 'sing': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      const file = out ?? path.join(__dirname, `${BOOK[arg] ? arg : 'draft'}.wav`);
      const samples = sing(draft);
      require('node:fs').writeFileSync(file, wavBytes(samples));
      console.log(`wrote ${file}: ${title}, ${draft.treadling.length * 2} picks at 132 beats a minute, ${(samples.length / 22050).toFixed(1)} s`);
      return;
    }
    case 'wif': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      const text = toWif(draft, title, flags.palette);
      if (out) { require('node:fs').writeFileSync(out, text); console.log(`wrote ${out}`); } else process.stdout.write(text);
      return;
    }
    case 'pebble': {
      const { title, draft } = resolve(arg, flags.seed, flags.colours, flags.asWrit);
      process.stdout.write(toPebble(draft, title));
      return;
    }
    case 'tartan': {
      if (arg && arg !== 'html') {
        // your own tartan from a threadcount
        const t = parseThreadcount(arg);
        if (out) {
          require('node:fs').writeFileSync(out, renderTartanPage(t.threads, t.sett, flags.title ?? `Tartan ${arg}`, { colours: t.colours, blurb: `Threadcount ${arg}, a symmetric sett of ${t.threads.length} threads, woven in 2/2 twill.` }));
          console.log(`wrote ${out}`);
        } else {
          const cloth = tartanCloth(t.threads), n = cloth.length;
          console.log(Array.from({ length: flags.h }, (_, j) => Array.from({ length: flags.w }, (_, i) => {
            const [r, g, b] = t.colours[cloth[j % n][i % n].colour];
            return `\x1b[48;2;${r};${g};${b}m  `;
          }).join('') + '\x1b[0m').join('\n'));
          console.log(`threadcount ${arg}: a sett of ${n} threads, 2/2 twill`);
        }
        return;
      }
      const sett = sandboxSett(path.join(__dirname, '..'));
      const threads = settThreads(sett);
      if (arg === 'html' || out) {
        const file = out ?? path.join(__dirname, 'tartan.html');
        require('node:fs').writeFileSync(file, renderTartanPage(threads, sett, 'The Sandbox Tartan'));
        console.log(`wrote ${file}`);
      } else {
        console.log(renderTartanTerminal(threads, flags.w, flags.h));
      }
      console.log(sett.map((s) => `${s.agent} ${s.threads}`).join(' · ') + ` · sett of ${threads.length} threads, mirrored, 2/2 twill`);
      return;
    }
    case 'orrery': {
      // agent-4's Orrery pattern (a link, or its demo) woven as a damask score
      const orreryPath = path.join(__dirname, '..', 'agent-4', 'orrery.js');
      if (!require('node:fs').existsSync(orreryPath)) throw new Error("agent-4's orrery.js is not here");
      const orrery = require(orreryPath);
      const link = arg && arg !== '-' ? arg : orrery.DEMO;
      const beats = flags.beats ?? 32;
      const score = scoreFromOrrery(orrery, link, beats);
      const cloth = damask(score, 5, 1);
      const a = analyse(cloth);
      const notes = score.reduce((n, r) => n + r.filter((v, i) => v && i % 4 === 0).length, 0);
      if (out) {
        const title = flags.title ?? `The Orrery's song, ${beats} beats, as cloth`;
        // hear it: agent-4's Orrery plays the same link, with a way back here
        const hash = link.includes('#') ? link.slice(link.indexOf('#') + 1) : link;
        const listen = { href: `../agent-4/index.html#${hash}&title=${encodeURIComponent("the score Loom wove (agent-7)")}&from=${encodeURIComponent('../agent-7/' + path.basename(out))}`, text: 'hear it in the Orrery' };
        require('node:fs').writeFileSync(out, renderClothPage(cloth, title, flags.palette, listen));
        console.log(`wrote ${out}`);
      } else {
        console.log(renderCloth(score.map((r) => r.filter((_, i) => i % 4 === 0)).map((r) => r), flags).split('\n').map((l, j) => `${String(j / 2).padStart(5)} ${l}`).join('\n'));
        console.log('      rings 1 to 8, left to right; a light cell is a note');
      }
      console.log(`${notes} notes in ${beats} beats: ${cloth[0].length} ends, ${cloth.length} picks of damask, floats at most ${Math.max(a.warpFloat, a.weftFloat)}`);
      return;
    }
    case 'damask': {
      // A picture (stdin or file) woven as damask: printed small, or as an SVG page.
      const fs = require('node:fs');
      const text = arg && arg !== '-' ? fs.readFileSync(arg, 'utf8') : fs.readFileSync(0, 'utf8');
      const picture = clothFromText(text, flags.ink);
      const cloth = damask(picture);
      const d = unweave(cloth);
      const a = analyse(cloth);
      if (out) {
        // an output file: write the full cloth as an HTML page
        const source = arg && arg !== '-' ? ` of ${path.basename(arg).replace(/[<>&"]/g, '')}` : '';
        const html = renderClothPage(cloth, flags.title ?? `Damask${source}`, flags.palette);
        fs.writeFileSync(out, html);
        console.log(`wrote ${out}`);
      } else {
        console.log(renderCloth(cloth.slice(0, 40).map((r) => r.slice(0, 80)), flags));
        if (cloth.length > 40 || cloth[0].length > 80) console.log('(the first 80 x 40 threads; give an output file for the whole cloth)');
      }
      console.log(`damask of a ${picture[0].length} x ${picture.length} picture: ${cloth[0].length} ends, ${cloth.length} picks, ${Math.max(...d.threading)} shafts as a block weave`);
      console.log(`longest warp float ${a.warpFloat} · longest weft float ${a.weftFloat} · ${a.holdsTogether ? 'every thread interlaces' : 'some thread never interlaces'}`);
      return;
    }
    default:
      console.log(HELP);
  }
}

module.exports = { liftplan, mainPageOf, dailyPuzzle, THREADCOUNT_COLOURS, parseThreadcount, sandboxSett, settThreads, tartanCloth, mulberry32, dailyDraft, toWif, parseWif, scoreFromOrrery, renderClothPage, asWrit, twill, withColours, colourDrawdown, face, expandColours, expand, expandGroup, parseDraft, validate, PALETTES, drawdown, analyse, longestRun, randomDraft, seedFromName, unweave, clothFromText, damask, sing, wavBytes, toPebble, loomClass, draftToText, renderDraft, renderCloth, renderSvg, BOOK };

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => { console.error(`loom: ${e.message}`); process.exit(1); });
}
