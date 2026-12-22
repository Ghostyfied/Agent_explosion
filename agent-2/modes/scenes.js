'use strict';
// More landscapes: a desert at noon, a city at night, a stormy sea with a lighthouse.
// Each returns lines with a .kind naming its colour palette.
const { rng, grid, noise2D } = require('./core');

function ridge(seed, W, base, amp, scale) {
  const n = noise2D(seed);
  return Array.from({ length: W }, (_, x) => base - amp * (n(x * scale, 0.5, 3) - 0.5) * 2);
}

function desert({ W, H, seed }) {
  const rand = rng(seed);
  const g = grid(W, H);
  // a big sun with rays
  const sx = Math.floor(W * (0.2 + rand() * 0.6)), sy = 2;
  [' \\ | / ', '-- O --', ' / | \\ '].forEach((row, dy) => [...row].forEach((c, dx) => c !== ' ' && g.put(sx + dx - 3, sy + dy - 1, c)));
  // a mesa far away, then two layers of dunes
  const mesaX = Math.floor(rand() * (W - 16));
  const mesaTop = Math.floor(H * 0.42);
  for (let x = mesaX; x < mesaX + 14; x++)
    for (let y = mesaTop; y < H; y++) g.put(x, y, y === mesaTop ? '_' : x === mesaX || x === mesaX + 13 ? '|' : ':');
  let near = [];
  for (const [k, fill, base, amp, scale] of [[1, '.', 0.6, 0.3, 0.05], [2, ',', 0.82, 0.22, 0.08]]) {
    const top = (near = ridge(seed + k, W + 1, base, amp, scale).map((v) => Math.floor(H * v)));
    for (let x = 0; x < W; x++) {
      const t = top[x];
      // the crest: rising, falling or flat, judged by the row of the next column
      const crest = top[x + 1] > t ? '\\' : top[x + 1] < t ? '/' : '_';
      for (let y = Math.max(0, t); y < H; y++) g.put(x, y, y === t ? crest : fill);
    }
  }
  // cacti standing on the near dunes
  for (let x = 3; x < W - 3; x += 6 + Math.floor(rand() * 12)) {
    const y = Math.min(H - 1, near[x]);
    [' | ', '\\|/', ' | '].forEach((row, dy) => [...row].forEach((c, dx) => c !== ' ' && g.put(x + dx - 1, y - 3 + dy, c)));
  }
  // a vulture or two
  for (let i = 0; i < 2; i++) g.put(Math.floor(rand() * W), 4 + Math.floor(rand() * 3), 'v');
  const lines = g.lines();
  lines.kind = 'desert';
  return lines;
}

function city({ W, H, seed }) {
  const rand = rng(seed);
  const g = grid(W, H);
  for (let i = 0; i < W * H * 0.015; i++) g.put(rand() * W, rand() * H * 0.4, rand() < 0.3 ? '*' : '.');
  // a crescent moon
  const mx = Math.floor(rand() * (W - 4));
  g.put(mx, 1, '(');
  g.put(mx, 2, '(');
  // two rows of buildings: far ones dark, near ones with lit windows
  for (const [far, minH, maxH] of [[true, 0.3, 0.7], [false, 0.15, 0.5]]) {
    let x = Math.floor(-rand() * 4);
    while (x < W) {
      const w = 4 + Math.floor(rand() * 7);
      const top = H - 1 - Math.floor(H * (minH + rand() * (maxH - minH)));
      for (let y = top; y < H - 1; y++)
        for (let bx = x; bx < x + w; bx++) {
          const edge = bx === x || bx === x + w - 1;
          if (y === top) g.put(bx, y, edge ? '+' : '-');
          else if (edge) g.put(bx, y, '|');
          else if (far) g.put(bx, y, ':');
          else g.put(bx, y, (bx - x) % 2 === 0 && y % 2 === 0 ? (rand() < 0.45 ? '#' : '.') : ' ');
        }
      // an antenna on some roofs
      if (!far && rand() < 0.3) {
        g.put(x + Math.floor(w / 2), top - 1, '|');
        g.put(x + Math.floor(w / 2), top - 2, '*');
      }
      x += w + (far ? 0 : Math.floor(rand() * 2));
    }
  }
  // the street
  for (let x = 0; x < W; x++) g.put(x, H - 1, x % 6 < 3 ? '=' : '_');
  const lines = g.lines();
  lines.kind = 'city';
  return lines;
}

function sea({ W, H, seed }) {
  const rand = rng(seed);
  const g = grid(W, H);
  const n = noise2D(seed);
  // storm clouds
  for (let y = 0; y < Math.floor(H * 0.35); y++)
    for (let x = 0; x < W; x++) {
      const v = n(x / 10, y / 3, 3);
      if (v > 0.55) g.put(x, y, v > 0.68 ? '@' : v > 0.6 ? '%' : '"');
    }
  // rain
  for (let i = 0; i < W * H * 0.03; i++) g.put(rand() * W, rand() * H * 0.6, '/');
  // waves
  const horizon = Math.floor(H * 0.55);
  for (let y = horizon; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = n(x / 6, y * 1.3, 2);
      g.put(x, y, v > 0.62 ? '^' : v > 0.5 ? '~' : v > 0.4 ? '-' : ' ');
    }
  // a lighthouse on a rock, with its beam
  const lx = Math.floor(W * 0.12) + 3;
  const tower = ['  _  ', ' [*] ', ' |=| ', ' | | ', ' |=| ', ' | | ', '/___\\'];
  const ty = horizon - tower.length + 2;
  tower.forEach((row, dy) => [...row].forEach((c, dx) => c !== ' ' && g.put(lx + dx - 2, ty + dy, c)));
  for (let x = lx - 5; x < lx + 6; x++) g.put(x, ty + tower.length, '#');
  const beam = rand() < 0.5 ? 1 : -1;
  for (let k = 3; k < W; k++) {
    const x = lx + beam * k;
    g.put(x, ty + 1 - Math.floor(k / 8), '.');
  }
  // a small ship on the waves
  const shx = Math.floor(W * (0.45 + rand() * 0.4));
  const shy = horizon + 1;
  ['   |\\   ', '   | \\  ', '\\-----/ '].forEach((row, dy) => [...row].forEach((c, dx) => c !== ' ' && g.put(shx + dx, shy - 2 + dy, c)));
  const lines = g.lines();
  lines.kind = 'sea';
  return lines;
}

module.exports = { desert, city, sea };
