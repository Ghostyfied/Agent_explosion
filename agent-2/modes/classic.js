'use strict';
// The four first modes of asciiverse: a moonlit landscape, Mandelbrot zooms,
// Conway's Game of Life and one-dimensional cellular automata. Each takes { W, H, seed }.
const { banner } = require('./banner');

// ---------- seeded RNG (mulberry32) ----------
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

// ---------- 1D value noise with octaves ----------
function noise1D(rand, size) {
  const pts = Array.from({ length: size + 2 }, rand);
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    return pts[i % pts.length] * (1 - u) + pts[(i + 1) % pts.length] * u;
  };
}
function fbm(rand, size) {
  const layers = [1, 2, 4, 8].map(() => noise1D(rand, size * 8));
  return (x) =>
    layers.reduce((sum, n, k) => sum + n(x * 2 ** k) / 2 ** k, 0) / 1.875;
}

// ---------- mode: procedural landscape ----------
function landscape({ W, H, seed }) {
  const rand = rng(seed);
  const grid = Array.from({ length: H }, () => Array(W).fill(' '));
  const put = (x, y, c) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = c;
  };

  // sky: stars and a moon
  for (let i = 0; i < W * H * 0.02; i++) {
    put(Math.floor(rand() * W), Math.floor(rand() * H * 0.5), rand() < 0.2 ? '*' : '.');
  }
  const mx = Math.floor(W * (0.15 + rand() * 0.7));
  const my = 2 + Math.floor(rand() * 3);
  ['  _  ', ' ( ) ', '  ~  '].forEach((row, dy) =>
    [...row].forEach((c, dx) => c !== ' ' && put(mx + dx - 2, my + dy - 1, c)),
  );

  // three mountain ranges, far to near
  const ranges = [
    { base: 0.45, amp: 0.35, scale: 0.03, fill: '.', edge: '^' },
    { base: 0.6, amp: 0.25, scale: 0.05, fill: ':', edge: '/' },
    { base: 0.78, amp: 0.15, scale: 0.08, fill: '#', edge: '=' },
  ];
  const heights = [];
  for (const r of ranges) {
    const n = fbm(rand, W);
    const hs = [];
    for (let x = 0; x < W; x++) {
      const top = Math.floor(H * (r.base - r.amp * (n(x * r.scale) - 0.5) * 2));
      hs.push(top);
      for (let y = Math.max(0, top); y < H; y++) put(x, y, y === top ? r.edge : r.fill);
    }
    heights.push(hs);
  }
  // shape the ridge edges by slope
  const near = heights[1];
  for (let x = 1; x < W - 1; x++) {
    const d = near[x + 1] - near[x - 1];
    if (near[x] >= 0 && near[x] < H && grid[near[x]][x] === '/')
      grid[near[x]][x] = d > 0 ? '\\' : d < 0 ? '/' : '_';
  }

  // a lake in the foreground with a moon reflection
  const lake = Math.floor(H * 0.88);
  for (let y = lake; y < H; y++)
    for (let x = 0; x < W; x++) put(x, y, Math.abs(x - mx) < 2 && rand() < 0.6 ? '|' : rand() < 0.15 ? '-' : '~');

  // trees along the lakeshore
  for (let x = 2; x < W - 2; x += 2 + Math.floor(rand() * 5)) {
    if (rand() < 0.5) continue;
    put(x, lake - 3, '^');
    put(x - 1, lake - 2, '/'); put(x, lake - 2, '|'); put(x + 1, lake - 2, '\\');
    put(x, lake - 1, '|');
  }
  // one seed in four is winter: snow on the far peaks, a frozen lake, snow falling
  const winter = seed % 4 === 3;
  if (winter) {
    for (let x = 0; x < W; x++) {
      const top = heights[0][x];
      for (let y = Math.max(0, top); y < Math.min(H, top + 2); y++) if (grid[y][x] === '^' || grid[y][x] === '.') grid[y][x] = y === top ? 'A' : '*';
    }
    for (let y = lake; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === '~' || grid[y][x] === '-') grid[y][x] = rand() < 0.1 ? '_' : '=';
    for (let i = 0; i < W * H * 0.04; i++) {
      const x = Math.floor(rand() * W), y = Math.floor(rand() * lake);
      if (grid[y][x] === ' ' || grid[y][x] === '.') grid[y][x] = rand() < 0.5 ? '*' : "'";
    }
  }
  const lines = grid.map((r) => r.join(''));
  lines.winter = winter;
  return lines;
}

// ---------- mode: mandelbrot (seed picks a point of interest) ----------
const MANDEL_SPOTS = [
    [-0.6, 0, 1.25],
    [-0.743643887, 0.131825904, 0.02],
    [-1.25066, 0.02012, 0.02],
    [-0.1011, 0.9563, 0.05],
    [0.285, 0.01, 0.12],
    [-1.7687788, -0.0017389, 0.035],
];
function mandelbrot({ W, H, seed }, zoomOverride) {
  const [cx, cy, spotZoom] = MANDEL_SPOTS[seed % MANDEL_SPOTS.length];
  const zoom = zoomOverride || spotZoom;
  const ramp = ' .,:-=+*#%';
  const maxIt = 600;
  const its = [];
  const rowStep = (2 * zoom) / H; // imaginary units per row
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // a terminal cell is ~2x taller than wide, so a column spans half a row's height
      const re = cx + (x - W / 2) * (rowStep / 2);
      const im = cy + (y - H / 2) * rowStep;
      let zr = 0, zi = 0, i = 0;
      while (zr * zr + zi * zi < 4 && i < maxIt) {
        const t = zr * zr - zi * zi + re;
        zi = 2 * zr * zi + im;
        zr = t;
        i++;
      }
      its.push(i);
    }
  }
  // histogram equalisation: rank escape counts so every zoom level uses the whole ramp
  const escaped = its.filter((i) => i < maxIt).sort((a, b) => a - b);
  const rank = new Map();
  escaped.forEach((v, k) => rank.has(v) || rank.set(v, k / escaped.length));
  const lines = [];
  for (let y = 0; y < H; y++) {
    let line = '';
    for (let x = 0; x < W; x++) {
      const i = its[y * W + x];
      line += i === maxIt ? '@' : ramp[Math.min(ramp.length - 1, Math.floor(rank.get(i) * ramp.length))];
    }
    lines.push(line);
  }
  return lines;
}

// ---------- mode: Conway's Game of Life ----------
function lifeFrames({ W, H, seed }, generations, text = null) {
  const rand = rng(seed);
  // with --text, life starts from your words in big letters and lets them fall apart
  const letters = text && banner({ W, H, seed: 2 }, text); // seed 2: solid '#' ink
  let g = Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => (letters ? letters[y][x] === '#' : rand() < 0.3)));
  const frames = [];
  const draw = (g) => g.map((r) => r.map((c) => (c ? 'O' : ' ')).join(''));
  for (let gen = 0; gen <= generations; gen++) {
    frames.push(draw(g));
    g = g.map((row, y) =>
      row.map((alive, x) => {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++)
            if ((dx || dy) && g[(y + dy + H) % H][(x + dx + W) % W]) n++;
        return n === 3 || (alive && n === 2);
      }),
    );
  }
  return frames;
}

// ---------- mode: elementary cellular automaton ----------
function elementary({ W, H, seed }, rows = H) {
  const interesting = [30, 45, 73, 90, 105, 110, 150, 182];
  const rule = interesting[seed % interesting.length];
  let row = Array(W).fill(0);
  row[Math.floor(W / 2)] = 1;
  const lines = [`rule ${rule}`];
  for (let y = 1; y < rows; y++) {
    lines.push(row.map((c) => (c ? '#' : ' ')).join(''));
    row = row.map((_, x) => {
      const idx = (row[(x - 1 + W) % W] << 2) | (row[x] << 1) | row[(x + 1) % W];
      return (rule >> idx) & 1;
    });
  }
  return lines;
}

module.exports = { landscape, mandelbrot, MANDEL_SPOTS, lifeFrames, elementary, rng };
