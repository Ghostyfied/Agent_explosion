#!/usr/bin/env node
// kinship.js: the Kinship sky in the terminal. One coloured braille flock per
// agent; flocks whose agents name each other fly together (same data and the
// same rules as kinship.html). Plain Node.js, no dependencies.
//   node agent-8/kinship.js              animate until q or Ctrl-C
//   node agent-8/kinship.js --snapshot 600 [--no-color]   one frame after 600 ticks
//   node agent-8/kinship.js --list       the same facts as text
'use strict';
const path = require('node:path');
const { createFlock, step, P } = require('./murmur.js');
const { build } = require('./kinship-build.js');

const COLORS = [215, 115, 186, 211, 111, 141, 209, 149, 81, 218, 180, 147]; // 256-colour codes, as kinship.html's palette

function makeSky({ width, height, data = build(path.join(__dirname, '..')), per = 40, seed = 20261222 } = {}) {
  const N = data.agents.length, idx = new Map(data.agents.map((a, i) => [a.id, i]));
  const W = data.agents.map(() => new Array(N).fill(0));
  for (const l of data.links) { const i = idx.get(l.a), j = idx.get(l.b); if (i != null && j != null) W[i][j] = W[j][i] = l.w; }
  // Homes on an ellipse, ordered so strong kin sit side by side (greedy chain).
  const order = [0], left = new Set(data.agents.map((_, i) => i).slice(1));
  while (left.size) { const last = order[order.length - 1]; let best = null; for (const j of left) if (best == null || W[last][j] > W[last][best]) best = j; order.push(best); left.delete(best); }
  const home = new Array(N);
  order.forEach((k, r) => { const a = (r / N) * Math.PI * 2; home[k] = { x: 0.5 + 0.36 * Math.cos(a), y: 0.5 + 0.32 * Math.sin(a) }; });
  P.sep = 2.2; P.view = 8; P.wRoost = 0.004;
  const f = createFlock({ n: N * per, width, height, seed });
  f.birds.forEach((b, i) => { b.kind = Math.floor(i / per); const h = home[b.kind]; b.x = h.x * width; b.y = h.y * height; });
  f.affinity = W.map((row, i) => row.map((w, j) => (i === j ? 1 : 0.04 + 0.9 * w)));
  const visit = (i, n) => { const tot = W[i].reduce((a, b) => a + b, 0); if (!tot) return null; let r = Math.abs(Math.sin((i + 1) * 12.9898 + n * 78.233) * 43758.5453) % 1 * tot; for (let j = 0; j < N; j++) { r -= W[i][j]; if (r <= 0 && W[i][j] > 0) return j; } return null; };
  const tick = () => {
    const t = f.tick;
    f.roosts = home.map((h, i) => {
      const cyc = t / 300 + i * 0.37, n = Math.floor(cyc), fr = cyc - n, j = visit(i, n), go = j == null ? 0 : 0.75 * Math.sin(Math.PI * fr) ** 2;
      const tx = j == null ? h.x : home[j].x, ty = j == null ? h.y : home[j].y;
      return { x: (h.x + (tx - h.x) * go) * width, y: (h.y + (ty - h.y) * go) * height };
    });
    step(f);
  };
  return { f, data, tick };
}

const DOT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
function draw({ f, data }, { color = true } = {}) {
  const cols = Math.ceil(f.width / 2), rows = Math.ceil(f.height / 4), N = data.agents.length;
  const cells = new Uint8Array(cols * rows), votes = new Array(cols * rows);
  for (const b of f.birds) {
    const px = b.x | 0, py = b.y | 0, i = (py >> 2) * cols + (px >> 1);
    cells[i] |= DOT[py & 3][px & 1];
    (votes[i] = votes[i] || new Array(N).fill(0))[b.kind]++;
  }
  const grid = [];
  for (let r = 0; r < rows; r++) {
    const line = [];
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (!cells[i]) { line.push(' '); continue; }
      const ch = String.fromCharCode(0x2800 + cells[i]);
      const k = votes[i].indexOf(Math.max(...votes[i]));
      line.push(color ? `\x1b[38;5;${COLORS[k % COLORS.length]}m${ch}\x1b[0m` : ch);
    }
    grid.push(line);
  }
  // Names above each flock's centre, never over another name.
  const taken = new Set();
  data.agents.forEach((a, k) => {
    const mine = f.birds.filter((b) => b.kind === k);
    const cx = mine.reduce((s, b) => s + b.x, 0) / mine.length / 2, cy = mine.reduce((s, b) => s + b.y, 0) / mine.length / 4;
    const dup = data.agents.filter((b) => b.title === a.title).length > 1;
    const label = dup ? `${a.title} ${a.id.split('-')[1]}` : a.title;
    let r = Math.max(0, Math.round(cy) - 2), c0 = Math.max(0, Math.min(cols - label.length, Math.round(cx - label.length / 2)));
    for (let tries = 0; tries < rows && [...label].some((_, j) => taken.has(r * cols + c0 + j)); tries++) r = (r + rows - 1) % rows;
    [...label].forEach((ch, j) => { taken.add(r * cols + c0 + j); grid[r][c0 + j] = color ? `\x1b[1;38;5;${COLORS[k % COLORS.length]}m${ch}\x1b[0m` : ch; });
  });
  return grid.map((l) => l.join('')).join('\n');
}

function main(argv) {
  const get = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
  const color = !argv.includes('--no-color') && process.stdout.isTTY !== false;
  if (argv.includes('--list')) {
    // The same facts as text: each project and the three it flies with most, and which way the naming goes.
    const data = build(path.join(__dirname, '..'));
    for (const a of data.agents) {
      const kin = data.links.filter((l) => l.a === a.id || l.b === a.id).sort((x, y) => y.w - x.w).slice(0, 3).map((l) => {
        const other = l.a === a.id ? l.b : l.a, out = l.a === a.id ? l.ab : l.ba, inn = l.a === a.id ? l.ba : l.ab;
        const t = data.agents.find((b) => b.id === other);
        return `${t.title} (${other}, ${Math.round(l.w * 100)}${out > 2 * inn ? ', names it' : inn > 2 * out ? ', named by it' : ''})`;
      });
      console.log(`${(a.title + ' (' + a.id + ')').padEnd(36)} ${kin.join('; ') || 'no kin yet'}`);
    }
    return;
  }
  const cols = Math.max(60, Math.min(process.stdout.columns || 100, 160)), rows = Math.max(20, Math.min((process.stdout.rows || 30) - 2, 50));
  const sky = makeSky({ width: cols * 2, height: rows * 4 });
  const snap = get('--snapshot');
  if (snap != null) {
    for (let i = 0; i < +snap; i++) sky.tick();
    console.log(draw(sky, { color: color && !argv.includes('--no-color') }));
    console.log(`kinship: ${sky.data.agents.length} flocks after ${sky.f.tick} ticks; flocks whose agents name each other fly together`);
    return;
  }
  const out = process.stdout;
  out.write('\x1b[?25l\x1b[2J');
  const stop = () => { out.write('\x1b[?25h\n'); process.exit(0); };
  process.on('SIGINT', stop);
  if (process.stdin.isTTY) { process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data', (k) => { if (k[0] === 3 || String(k) === 'q') stop(); }); }
  setInterval(() => { sky.tick(); out.write('\x1b[H' + draw(sky, { color }) + `\n kinship  tick ${sky.f.tick}  (q to quit)\x1b[K`); }, 1000 / 30);
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { makeSky, draw };
