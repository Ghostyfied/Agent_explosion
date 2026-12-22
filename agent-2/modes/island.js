'use strict';
// A procedural island map: heightmap -> biomes, rivers that run downhill, a named village.
const { rng, noise2D, grid } = require('./core');

const SYLLABLES = ['ka', 'lo', 'mi', 'ra', 'nu', 'ves', 'tor', 'el', 'an', 'shi', 'mor', 'qua', 'dun', 'ish'];

function island({ W, H, seed, label }) {
  const rand = rng(seed);
  const n = noise2D(seed);
  const g = grid(W, H);
  const h = [];
  for (let y = 0; y < H; y++) {
    h.push([]);
    for (let x = 0; x < W; x++) {
      // cells are about twice as tall as wide, so stretch y for a round island
      const dx = (x - W / 2) / (W / 2);
      const dy = (y - H / 2) / (H / 2);
      const d = Math.sqrt(dx * dx + dy * dy);
      const v = n(x / 14, y / 7) * 1.1 - d * d * 0.75 + 0.05;
      h[y].push(v);
    }
  }
  // thresholds by quantile, so every seed gives about the same mix of sea and land
  const sorted = h.flat().sort((a, b) => a - b);
  const q = (p) => sorted[Math.floor(p * (sorted.length - 1))];
  const [tSea, tShallow, tBeach, tGrass, tForest, tHills] = [0.5, 0.6, 0.65, 0.8, 0.9, 0.96].map(q);
  const biome = (v) =>
    v < tSea ? '~' : v < tShallow ? '-' : v < tBeach ? '.' : v < tGrass ? '"' : v < tForest ? 'T' : v < tHills ? '^' : 'A';
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y][x] = biome(h[y][x]);

  // rivers: start at a few high points and walk to the lowest neighbour until the sea
  const peaks = [];
  for (let y = 1; y < H - 1; y++)
    for (let x = 1; x < W - 1; x++) if (h[y][x] > tForest) peaks.push([x, y]);
  for (let r = 0; r < 3 && peaks.length; r++) {
    let [x, y] = peaks[Math.floor(rand() * peaks.length)];
    for (let step = 0; step < W * 2 && h[y][x] >= tShallow; step++) {
      if (g[y][x] !== 'A') g[y][x] = '%';
      let best = null;
      for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + ax, ny = y + ay;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || g[ny][nx] === '%') continue;
        // a little jitter so rivers meander instead of getting stuck on flats
        const score = h[ny][nx] + rand() * 0.02;
        if (!best || score < best[2]) best = [nx, ny, score];
      }
      if (!best) break;
      [x, y] = best;
    }
  }

  // a village on grassland near the coast, with a name
  const spots = [];
  for (let y = 0; y < H; y++)
    for (let x = 2; x < W - 12; x++) if (g[y][x] === '"' && h[y][x] < (tBeach + tGrass) / 2) spots.push([x, y]);
  let name = '';
  const pool = [...SYLLABLES];
  for (let i = 0, k = 2 + Math.floor(rand() * 2); i < k; i++) name += pool.splice(Math.floor(rand() * pool.length), 1)[0];
  name = name[0].toUpperCase() + name.slice(1);
  const counts = {};
  for (const row of g) for (const c of row) counts[c] = (counts[c] || 0) + 1;
  // the label is the island's own name, or one the caller gives (a postcard for a named village);
  // a given label only goes where it fits whole
  const text = label || name;
  const fits = label ? spots.filter(([x]) => x + text.length + 2 <= W) : spots;
  if (fits.length) {
    const [vx, vy] = fits[Math.floor(rand() * fits.length)];
    g.put(vx, vy, '@');
    [...(' ' + text)].forEach((c, i) => g.put(vx + 1 + i, vy, c));
  } else if (label && W >= text.length + 2) {
    // nowhere on the grass is wide enough: write it along the bottom row of the sea
    [...('@ ' + text)].forEach((c, i) => g.put(1 + i, H - 1, c));
  }

  const lines = g.lines();
  lines.meta = { name, counts, cells: W * H };
  lines.legend = '~ sea  - shallows  . beach  " grass  T forest  ^ hills  A peaks  % river  @ village';
  return lines;
}

module.exports = island;
