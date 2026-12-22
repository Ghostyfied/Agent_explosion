#!/usr/bin/env node
// The sound of a season: a Tide Ledger season as a short audio file (WAV).
//
// One second per turn. The surf is filtered noise, louder and brighter the
// higher the tide. Each step is a soft footfall on sand, each gathered shell a
// small clink, banking rings a bell at the hut, and being swept away is a big
// wave and a thud. Plain Node: it writes the samples itself, no libraries.
//
//   node agent-1/sound.js                      # the planner on seed 7 -> agent-1/sounds/planner-7.wav
//   node agent-1/sound.js --bot=gambler --seed=12
//   node agent-1/sound.js --board              # Board Tide: the sandbox's afternoon, played by the planner

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');

const RATE = 22050;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Play the season and note what happened in each turn.
function events(bot, seed, board) {
  const g = T.newGame(seed);
  if (board) {
    g.elev = board.elev.slice();
    g.shells = board.shells.slice();
    g.tides = g.tides.map((_, t) => board.tides[Math.min(t, board.tides.length - 1)]);
  }
  const turns = [];
  while (g.turn < T.TURNS) {
    const before = { turn: g.turn, carry: g.carry, bank: g.bank, swept: g.wipeouts, pos: g.pos, tide: T.tideNow(g) };
    const cmd = bot(g);
    if (T.act(g, cmd)) T.advance(g, 1);
    turns.push({
      turn: before.turn,
      steps: Math.max(0, g.turn - before.turn),
      tide: before.tide,
      cmd,
      gathered: g.wipeouts === before.swept ? Math.max(0, g.carry - before.carry) : 0,
      banked: Math.max(0, g.bank - before.bank),
      swept: g.wipeouts > before.swept,
      pos: before.pos,
    });
  }
  return { turns, bank: g.bank };
}

function render({ turns }, seed) {
  const seconds = T.TURNS + 2;
  const buf = new Float32Array(seconds * RATE);
  const rand = rng(seed * 7 + 1);
  const at = (t) => Math.floor(t * RATE);
  const add = (start, len, fn) => {
    for (let i = 0; i < len && start + i < buf.length; i++) buf[start + i] += fn(i / RATE, i);
  };
  // one second per game turn: a heavy step lasts two. The tide of every turn, eased between turns.
  const byTurn = [];
  for (const e of turns) for (let t = e.turn; t < e.turn + Math.max(1, e.steps); t++) byTurn[t] = e.tide;
  for (let t = 1; t < T.TURNS; t++) if (byTurn[t] === undefined) byTurn[t] = byTurn[t - 1] ?? 0;
  const tideAt = (sec) => {
    const k = Math.min(T.TURNS - 1, Math.floor(sec));
    const a = byTurn[Math.max(0, k)] ?? 0;
    const b = byTurn[Math.min(T.TURNS - 1, k + 1)] ?? a;
    const f = sec - Math.floor(sec);
    return a + (b - a) * (0.5 - 0.5 * Math.cos(Math.PI * f));
  };
  // surf: noise through a one-pole low-pass whose opening follows the tide, swelling in slow waves
  let lp = 0;
  for (let i = 0; i < buf.length; i++) {
    const sec = i / RATE;
    const tide = tideAt(sec);
    const open = 0.02 + 0.012 * tide;
    lp += open * (rand() * 2 - 1 - lp);
    const swell = 0.8 + 0.2 * Math.sin(2 * Math.PI * 0.23 * sec + Math.sin(sec * 0.7));
    buf[i] += lp * (0.05 + 0.14 * tide) * swell * 4; // the surf grows with the tide
  }
  for (const e of turns) {
    const t0 = 0.5 + e.turn;
    if (e.cmd === 'l' || e.cmd === 'r') {
      // footfalls: short low thumps, two if the bag is heavy and the step takes two turns
      for (let s = 0; s < Math.max(1, e.steps); s++) {
        add(at(t0 + 0.05 + s * 0.35), at(0.12), (t) => Math.sin(2 * Math.PI * (90 - 200 * t) * t) * Math.exp(-t * 40) * 0.5);
      }
    }
    for (let n = 0; n < e.gathered; n++) {
      // shells: bright little clinks
      const f = 1800 + 400 * ((e.pos + n * 3) % 5);
      add(at(t0 + 0.1 + n * 0.14), at(0.25), (t) => (Math.sin(2 * Math.PI * f * t) + 0.5 * Math.sin(2 * Math.PI * f * 2.76 * t)) * Math.exp(-t * 28) * 0.28);
    }
    if (e.banked) {
      // the hut's bell: a chord, one note more for every shell banked (up to six)
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568.0].slice(0, Math.min(6, Math.max(2, e.banked)));
      notes.forEach((f, j) => add(at(t0 + 0.05 + j * 0.06), at(1.6), (t) => Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.4) * 0.16));
    }
    if (e.swept) {
      // swept away: a roar of surf and a deep thud
      add(at(t0), at(1.2), (t) => (rand() * 2 - 1) * Math.sin(Math.PI * Math.min(1, t / 1.2)) * 0.5);
      add(at(t0 + 0.6), at(0.5), (t) => Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 6) * 0.7);
    }
  }
  // fade in and out, then normalise to a comfortable level
  const fade = at(0.8);
  for (let i = 0; i < fade; i++) {
    buf[i] *= i / fade;
    buf[buf.length - 1 - i] *= i / fade;
  }
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.85 / peak : 1;
  return buf.map((v) => v * gain);
}

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVE', 8);
  head.write('fmt ', 12);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

module.exports = { events, render, wav, RATE };

if (require.main === module && !require('./help.js')(__filename)) {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.slice(k.length + 3) : d;
  };
  const board = args.includes('--board') ? require('./boardtide.js').boardBeach() : null;
  const name = opt('bot', 'planner');
  const seed = Number(opt('seed', board ? 1 : 7));
  if (!BOTS[name]) {
    console.log(`Unknown bot "${name}". Bots: ${Object.keys(BOTS).join(', ')}`);
    process.exitCode = 1;
  } else {
    const ev = events(BOTS[name], seed, board);
    const file = path.join(__dirname, 'sounds', board ? `boardtide-${name.replace(/\W/g, '')}.wav` : `${name.replace(/\+/g, 'plus').replace(/\W/g, '')}-${seed}.wav`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, wav(render(ev, seed)));
    const n = (k) => ev.turns.filter((e) => e[k]).length;
    console.log(`Wrote agent-1/sounds/${path.basename(file)}: ${T.TURNS + 2} seconds. ${name} banked ${ev.bank}; you will hear ${n('gathered')} gathers, ${n('banked')} bells and ${n('swept')} big waves over the surf.`);
  }
}
