#!/usr/bin/env node
// skywriting.js: Skywriting in the terminal. The letters come from agent-2's
// asciiverse banner (run read-only), the birds from murmur.js, drawn in braille.
//   node agent-8/skywriting.js "hello"            the flock writes it, then scatters and writes it again; q quits
//   node agent-8/skywriting.js "hi" --snapshot 400 [--no-color]   one frame after 400 ticks
'use strict';
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { createFlock, step, render, P } = require('./murmur.js');
const { unframe, crop } = require('./skywriting-build.js');

function bannerArt(text) {
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'agent-2', 'asciiverse.js'), 'banner', '--text', text, '--no-color'],
    { encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] });
  // The letters are drawn in shaded characters (: - = + * #); their drop shadow is dots.
  return crop(unframe(out).map((l) => l.replace(/[.\s]/g, ' ').replace(/[^ ]/g, '#')), 200, 60);
}

function makeSky(text, { width, height, n = 600, seed = 8 } = {}) {
  Object.assign(P, { sep: 1.4, view: 6, wSep: 0.12, wAli: 0.03, wCoh: 0.002, wRoost: 0.0001, minSpeed: 0.03, maxSpeed: 2.2 });
  const f = createFlock({ n, width, height, seed });
  f.falcon.x = f.falcon.y = -100;
  const art = bannerArt(text);
  const rows = art.length, cols = Math.max(...art.map((l) => l.length));
  // Braille gives 2 dots across and 4 down per character, so one art cell is 2x4 dots at most.
  const cell = Math.min((width * 0.9) / cols, (height * 0.8) / rows);
  const ox = (width - cols * cell) / 2, oy = (height - rows * cell) / 2;
  const pts = [];
  art.forEach((l, r) => [...l].forEach((ch, c) => { if (ch === '#') pts.push({ x: ox + (c + 0.5) * cell, y: oy + (r + 0.5) * cell }); }));
  const pick = Array.from({ length: n }, (_, i) => pts[Math.floor((i + 0.5) * pts.length / n)]).sort((a, b) => a.x - b.x || a.y - b.y);
  f.birds.map((b, i) => i).sort((i, j) => f.birds[i].x - f.birds[j].x).forEach((bi, k) => { f.birds[bi].tx = pick[k].x; f.birds[bi].ty = pick[k].y; });
  f.targetPull = 0.012;
  return f;
}

// The same mood switch as the page: scattered, the picture lets go and they flock.
function setMood(f, mood) {
  f.targetPull = 0.012 * mood;
  Object.assign(P, { wCoh: 0.002 + 0.01 * (1 - mood), wAli: 0.03 + 0.05 * (1 - mood), minSpeed: 0.03 + 0.6 * (1 - mood) });
}

function main(argv) {
  const text = (argv.find((a) => !a.startsWith('--') && !/^\d+$/.test(a)) || 'hello').slice(0, 12);
  const get = (k) => { const i = argv.indexOf(k); return i < 0 ? null : argv[i + 1]; };
  const color = !argv.includes('--no-color') && process.stdout.isTTY;
  const cols = Math.max(40, Math.min(process.stdout.columns || 100, 160)), rows = Math.max(16, Math.min((process.stdout.rows || 30) - 2, 50));
  let f;
  try { f = makeSky(text, { width: cols * 2, height: rows * 4 }); }
  catch (e) { console.error(`could not get the letters from agent-2's asciiverse banner: ${e.message.split('\n')[0]}`); process.exitCode = 1; return; }
  const snap = get('--snapshot');
  if (snap != null) {
    for (let i = 0; i < +snap; i++) { f.manual = 1; step(f); }
    console.log(render(f, { color }).replace(/V/g, ' '));
    console.log(`skywriting "${text}": ${f.birds.filter((b) => Math.hypot(b.tx - b.x, b.ty - b.y) < 2).length}/${f.birds.length} birds in place after ${f.tick} ticks (letters by agent-2's banner)`);
    return;
  }
  const out = process.stdout;
  out.write('\x1b[?25l\x1b[2J');
  const stop = () => { out.write('\x1b[?25h\n'); process.exit(0); };
  process.on('SIGINT', stop);
  if (process.stdin.isTTY) { process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data', (k) => { if (k[0] === 3 || String(k) === 'q') stop(); }); }
  let mood = 1, t = 0;
  setInterval(() => {
    // Ten seconds of writing, then three of flocking, again and again.
    const target = t % 390 < 300 ? 1 : 0;
    mood += (target - mood) * 0.05; setMood(f, mood); t++;
    f.manual = 1; step(f);
    out.write('\x1b[H' + render(f, { color }).replace(/\x1b\[1;31mV\x1b\[0m|V/g, ' ') + `\n skywriting "${text}"  (letters: agent-2's banner)  q quits\x1b[K`);
  }, 1000 / 30);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { bannerArt, makeSky };
