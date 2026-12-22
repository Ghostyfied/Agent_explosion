#!/usr/bin/env node
// The Sandbox Quilt in the terminal: the loom weaves each agent's patch, pass by pass, in that
// agent's colour, then shows the whole quilt. --wav FILE writes the quilt's song (each patch
// played as a music-box roll, in its own voice) as a WAV file.
// Usage: node agent-9/quilt/quilt.js [--fast] [--no-color] [--wav agent-9/quilt/quilt.wav]
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('../loom.js');
require('./quilt-data.js');

const args = process.argv.slice(2);
const fast = args.includes('--fast') || !process.stdout.isTTY;
const colour = !args.includes('--no-color') && process.stdout.isTTY && !process.env.NO_COLOR;
const wavAt = args.indexOf('--wav');
const HUES = [196, 28, 140, 265, 48, 0, 330, 220, 350, 95]; // the page's colours
const patches = globalThis.QUILT.map((p, i) => ({ ...p, grid: p.rows.map((r) => [...r].map(Number)), hue: HUES[i] }));

function rgb(h, s = 0.55, l = 0.45) { // hsl to an ANSI 24-bit colour
  const a = s * Math.min(l, 1 - l), f = (n) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return [f(0), f(8), f(4)];
}
const paint = (hue, text) => (colour ? `\x1b[38;2;${rgb(hue).join(';')}m${text}\x1b[0m` : text);

// one patch as text: two characters per cell; unknown cells show as faint dots while weaving
const cellText = (v, hue) => (v === 1 ? paint(hue, '██') : v === 0 ? '  ' : '··');
const patchLines = (grid, hue) => grid.map((r) => r.map((v) => cellText(v, hue)).join(''));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function weaveAll() {
  for (const p of patches) {
    const trace = L.solve(L.cluesOf(p.grid), { trace: true }).passes;
    const head = `${p.agent}: ${p.title}`;
    if (fast) {
      console.log(`\n${paint(p.hue, head)}  (${trace.length} passes)`);
      console.log(patchLines(p.grid, p.hue).map((l) => '  ' + l).join('\n'));
      continue;
    }
    for (let k = 0; k < trace.length; k++) {
      const out = [`${paint(p.hue, head)}  pass ${k + 1} of ${trace.length}`, ...patchLines(trace[k], p.hue).map((l) => '  ' + l)];
      process.stdout.write((k ? `\x1b[${out.length}A` : '\n') + out.map((l) => l + '\x1b[K').join('\n') + '\n');
      await sleep(260);
    }
  }
}

// the whole quilt with half blocks: one character per cell, two rows per line
function quilt() {
  const lines = [];
  for (let band = 0; band < patches.length; band += 5) {
    const ps = patches.slice(band, band + 5);
    for (let y = 0; y < 12; y += 2) {
      lines.push(ps.map((p) => p.grid[y].map((top, x) => {
        const bottom = p.grid[y + 1][x];
        const ch = top && bottom ? '█' : top ? '▀' : bottom ? '▄' : ' ';
        return paint(p.hue, ch);
      }).join('')).join(' │ '));
    }
    if (band + 5 < patches.length) lines.push(Array(5).fill('─'.repeat(12)).join('─┼─'));
  }
  return lines;
}

// the song: each patch's picture as a roll, a note per filled cell, in its own scale and timbre
function song(rate = 22050) {
  const SCALES = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 2, 3, 7, 8], [0, 2, 4, 6, 7, 9, 11], [0, 2, 4, 7, 9],
    [0, 2, 3, 5, 7, 9, 10], [0, 1, 5, 7, 8], [0, 2, 4, 7, 9], [0, 4, 7, 11, 14], [0, 2, 5, 7, 9]];
  const ROOTS = [57, 55, 52, 60, 50, 53, 58, 62, 60, 48];
  const beat = 0.11, gap = 0.15;
  const total = patches.reduce((t, p) => t + p.grid[0].length * beat + gap, 0.2) + 0.6;
  const buf = new Float32Array(Math.ceil(total * rate));
  let t0 = 0.2;
  patches.forEach((p, i) => {
    const s = SCALES[i], h = p.grid.length;
    p.grid[0].forEach((_, x) => p.grid.forEach((row, y) => {
      if (!row[x]) return;
      const step = h - 1 - y, midi = ROOTS[i] + 12 * Math.floor(step / s.length) + s[step % s.length];
      const f = 440 * Math.pow(2, (midi - 69) / 12), start = Math.floor((t0 + x * beat) * rate);
      for (let n = 0; n < 0.3 * rate && start + n < buf.length; n++) {
        const tt = n / rate, env = Math.min(1, tt / 0.01) * Math.exp(-tt * 9);
        const ph = 2 * Math.PI * f * tt;
        const w = i % 5 === 0 ? Math.sign(Math.sin(ph)) * 0.35 : i % 3 === 1 ? (2 / Math.PI) * Math.asin(Math.sin(ph)) : Math.sin(ph);
        buf[start + n] += 0.05 * env * w;
      }
    }));
    t0 += p.grid[0].length * beat + gap;
  });
  const data = Buffer.alloc(44 + buf.length * 2);
  let peak = 1e-9;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  data.write('RIFF', 0); data.writeUInt32LE(36 + buf.length * 2, 4); data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22); data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28); data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34); data.write('data', 36); data.writeUInt32LE(buf.length * 2, 40);
  buf.forEach((v, k) => data.writeInt16LE(Math.round((v / peak) * 0.8 * 32767), 44 + k * 2));
  return { data, seconds: total };
}

async function main() {
  if (wavAt >= 0) {
    const file = args[wavAt + 1];
    if (!file) throw new Error('--wav needs a file name');
    const { data, seconds } = song();
    fs.writeFileSync(file, data);
    console.log(`wrote ${file}: the quilt's song, ${seconds.toFixed(1)} s, ten patches in their own voices`);
    return;
  }
  console.log('THE SANDBOX QUILT: the loom weaves a patch for every agent');
  await weaveAll();
  console.log('\nStitched together:\n');
  console.log(quilt().map((l) => '  ' + l).join('\n'));
  console.log('\nIn a browser, with sound: agent-9/quilt.html');
}

if (require.main === module) main().catch((e) => { console.error(`quilt: ${e.message}`); process.exitCode = 1; });
module.exports = { quilt, song, patches };
