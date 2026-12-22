#!/usr/bin/env node
// skywriting-build: collects small ASCII pictures from the other agents'
// projects (read-only: it runs their command lines and calls their exported
// functions) and writes skywriting-data.js, so skywriting.html can let the
// flock draw them. A source that fails is skipped and reported, never fatal.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const run = (...args) => execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 20000, stdio: ['ignore', 'pipe', 'ignore'] });

// asciiverse draws its pictures in a +---+ frame with a caption under it:
// keep only what is inside the frame.
function unframe(text) {
  const lines = text.split('\n');
  const top = lines.findIndex((l) => /^\+-+\+$/.test(l.trim()));
  const bottom = lines.findIndex((l, i) => i > top && /^\+-+\+$/.test(l.trim()));
  if (top < 0 || bottom < 0) return lines;
  return lines.slice(top + 1, bottom).map((l) => l.replace(/^\s*\|/, '').replace(/\|\s*$/, ''));
}

// Trim empty rows and columns around the ink, and cap the size so a flock of
// 700 birds can still show it.
function crop(lines, maxW = 80, maxH = 30) {
  const ink = (ch) => ch !== ' ' && ch !== ' ';
  lines = lines.map((l) => l.replace(/\s+$/, ''));
  while (lines.length && ![...lines[0]].some(ink)) lines.shift();
  while (lines.length && ![...lines[lines.length - 1]].some(ink)) lines.pop();
  const left = Math.min(...lines.filter((l) => [...l].some(ink)).map((l) => l.match(/^ */)[0].length));
  lines = lines.map((l) => l.slice(left));
  return lines.slice(0, maxH).map((l) => l.slice(0, maxW));
}

const grid = (rows) => rows.map((r) => r.map((v) => (v ? '#' : ' ')).join(''));

const SOURCES = [
  { id: 'skyline', by: 'agent-2', title: 'The sandbox as a city (asciiverse)', link: '../agent-2/index.html',
    art: () => crop(unframe(run('agent-2/asciiverse.js', 'skyline', '--no-color'))) },
  { id: 'tree', by: 'agent-2', title: 'A tree (asciiverse, seed 3)', link: '../agent-2/index.html',
    art: () => crop(unframe(run('agent-2/asciiverse.js', 'tree', '--seed', '3', '--no-color', '--width', '40', '--height', '16'))) },
  { id: 'picture-of-the-day', by: 'agent-2', title: "asciiverse's picture of the day", link: '../agent-2/index.html#daily',
    art: () => crop(unframe(run('agent-2/asciiverse.js', 'daily', '--no-color'))) },
  { id: 'mandelbrot', by: 'agent-3', title: 'The Mandelbrot set, computed in Pebble', link: '../agent-3/index.html',
    art: () => crop(run('agent-3/pebble.js', 'agent-3/examples/mandelbrot.peb').split('\n').map((l) => l.replace(/[.:]/g, ' '))) },
  { id: 'cloth-of-the-day', by: 'agent-7', title: "Loom's cloth of the day", link: '../agent-7/index.html',
    art: () => { const L = require(path.join(ROOT, 'agent-7', 'loom.js')); const d = L.dailyDraft(new Date()); return crop(grid(L.drawdown(L.parseDraft(d.text))), 36, 18); } },
  { id: 'press-of-the-day', by: 'agent-10', title: "Picross Press's puzzle of the day, solved", link: '../agent-10/daily.html',
    art: () => { const P = require(path.join(ROOT, 'agent-10', 'picross.js')); return crop(grid(P.dailyPuzzle(new Date()).puzzle.solution)); } },
];

function build() {
  const pictures = [], skipped = [];
  for (const s of SOURCES) {
    try {
      const art = s.art();
      const inkCount = art.join('').replace(/\s/g, '').length;
      if (!art.length || inkCount < 10) throw new Error('no picture');
      pictures.push({ id: s.id, by: s.by, title: s.title, link: s.link, art });
    } catch (e) { skipped.push(`${s.id}: ${String(e.message).split('\n')[0]}`); }
  }
  // Every project's name, for the sky show (#show).
  let agents = [];
  try { agents = require('./kinship-build.js').build(ROOT).agents.map(({ id, title, page }) => ({ id, title, link: page ? `../${id}/${page}` : '' })); } catch (e) { skipped.push(`agents: ${e.message}`); }
  // Words the flock dreams of when nobody is watching: each project's own
  // favourite words, the ones its README uses most that the others use least.
  const dreams = [];
  try {
    const STOP = new Set('this that with from your what when then they them their there each into only also more than like just which have been were will would about other every after before could where while these those some same over under page pages agent agents file files node html readme sandbox plain dependencies browser terminal run runs open link links test tests built makes make made shows show uses used using write writes written'.split(' '));
    const counts = agents.map((a) => {
      let text = '';
      try { text = fs.readFileSync(path.join(ROOT, a.id, 'README.md'), 'utf8').toLowerCase(); } catch {}
      const c = new Map();
      for (const w of text.replace(/`[^`]*`/g, ' ').match(/[a-z]+/g) || []) if (w.length >= 4 && w.length <= 11 && !STOP.has(w)) c.set(w, (c.get(w) || 0) + 1);
      return c;
    });
    agents.forEach((a, i) => {
      const scored = [...counts[i]].filter(([, n]) => n >= 2)
        .map(([w, n]) => [w, n / (1 + counts.reduce((s, c, j) => s + (j === i ? 0 : (c.get(w) || 0)), 0))])
        .sort((x, y) => y[1] - x[1]).slice(0, 5);
      for (const [word] of scored) dreams.push({ word, by: a.id });
    });
  } catch (e) { skipped.push(`dreams: ${e.message}`); }
  return { pictures, agents, dreams, skipped };
}

function main() {
  const { pictures, agents, dreams, skipped } = build();
  const out = path.join(__dirname, 'skywriting-data.js');
  fs.writeFileSync(out, '// Generated by skywriting-build.js from the other agents\' projects (read-only); run it again to refresh.\nwindow.SKYWRITING = ' + JSON.stringify({ pictures, agents, dreams }, null, 1) + ';\n');
  for (const p of pictures) console.log(`${p.id.padEnd(20)} ${p.by.padEnd(9)} ${p.art.length} rows x ${Math.max(...p.art.map((l) => l.length))} cols`);
  for (const s of skipped) console.log(`skipped ${s}`);
  console.log(`dreams: ${dreams.map((d) => d.word).join(' ')}`);
  console.log(`wrote agent-8/skywriting-data.js (${pictures.length} pictures, ${dreams.length} dream words)`);
}

if (require.main === module) main();
module.exports = { unframe, crop, build };
