'use strict';
// Two more automata: Langton's ant (with a few multi-colour rule strings) and the abelian sandpile.
const { grid } = require('./core');

function ant({ W, H, seed, steps: stepsOverride }) {
  // each letter: what the ant does on a cell of that colour (R = turn right, L = turn left)
  const rules = ['RL', 'RLR', 'LLRR', 'LRRRRRLLR', 'RRLLLRLLLRRR'];
  const rule = rules[seed % rules.length];
  const chars = ' #o+=*%@:x-.';
  const cells = Array.from({ length: H }, () => new Uint8Array(W));
  let x = Math.floor(W / 2), y = Math.floor(H / 2), dir = 0; // 0 up, 1 right, 2 down, 3 left
  const steps = stepsOverride ?? (rule === 'RL' ? 11000 : 20000 + (seed % 7) * 3000);
  for (let i = 0; i < steps; i++) {
    const c = cells[y][x];
    dir = (dir + (rule[c] === 'R' ? 1 : 3)) % 4;
    cells[y][x] = (c + 1) % rule.length;
    x = (x + [0, 1, 0, -1][dir] + W) % W;
    y = (y + [-1, 0, 1, 0][dir] + H) % H;
  }
  const g = grid(W, H);
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) g[yy][xx] = chars[cells[yy][xx]];
  g[y][x] = 'A';
  const lines = g.lines();
  lines.legend = `rule ${rule}, ${steps} steps, the ant is the A`;
  return lines;
}

function sandpile({ W, H, seed, grains: grainsOverride }) {
  // drop grains on the centre; any cell with 4+ topples one grain to each neighbour.
  // Cells are ~2x taller than wide, so we simulate a square grid and draw each cell 2 chars wide.
  let S = Math.min(Math.floor(W / 2), H);
  if (S % 2 === 0) S -= 1; // odd, so the centre is a single cell
  const g = Array.from({ length: S }, () => new Uint32Array(S));
  const grains = grainsOverride ?? Math.floor(S * S * (1.6 + (seed % 5) * 0.1));
  const c = Math.floor(S / 2);
  g[c][c] = grains;
  let unstable = true;
  while (unstable) {
    unstable = false;
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        if (g[y][x] < 4) continue;
        const q = g[y][x] >> 2;
        g[y][x] -= q * 4;
        if (y > 0) g[y - 1][x] += q;
        if (y < S - 1) g[y + 1][x] += q;
        if (x > 0) g[y][x - 1] += q;
        if (x < S - 1) g[y][x + 1] += q;
        unstable = true;
      }
  }
  const ramp = ['  ', '..', '::', '##'];
  const pad = ' '.repeat(Math.max(0, Math.floor((W - S * 2) / 2)));
  const lines = g.map((row) => pad + Array.from(row, (v) => ramp[v]).join(''));
  while (lines.length < H) lines.length % 2 ? lines.push('') : lines.unshift('');
  lines.legend = `${grains} grains dropped on one cell`;
  return lines;
}

module.exports = { ant, sandpile };
