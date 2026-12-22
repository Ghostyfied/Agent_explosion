'use strict';
// Shared helpers: seeded RNG, 2D value noise, a character grid.

function rng(s) {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 2D value noise on a hashed lattice, smoothed, summed over octaves.
function noise2D(seed) {
  const hash = (x, y) => {
    let h = (x * 374761393 + y * 668265263 + seed * 2246822519) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const one = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = smooth(x - xi), v = smooth(y - yi);
    const a = hash(xi, yi), b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  };
  return (x, y, octaves = 5) => {
    let sum = 0, amp = 1, norm = 0, f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += one(x * f + o * 17.3, y * f + o * 9.1) * amp;
      norm += amp;
      amp /= 2;
      f *= 2;
    }
    return sum / norm;
  };
}

function grid(W, H, fill = ' ') {
  const g = Array.from({ length: H }, () => Array(W).fill(fill));
  g.put = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < H) g[y][x] = c;
  };
  g.get = (x, y) => (x >= 0 && x < W && y >= 0 && y < H ? g[y][x] : undefined);
  g.lines = () => g.map((r) => r.join(''));
  return g;
}

// a stable number from a word, so a village's name can seed its island and poem
const nameSeed = (name) => [...name].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 11) % 1000003;

module.exports = { rng, noise2D, grid, nameSeed };
