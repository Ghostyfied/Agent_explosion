'use strict';
// An ASCII aquarium: fish of a few species swim at their own speeds, bubbles rise,
// seaweed sways, a crab walks the sand. aquarium(ctx, t) draws the tank at time t.
const { rng, grid } = require('./core');

const SPECIES = [
  { right: '><>', left: '<><', speed: 0.9 },
  { right: '><(((*>', left: '<*)))><', speed: 0.5 },
  { right: '>-==o>', left: '<o==-<', speed: 1.3 },
  { right: "}<)'>", left: "<'(>{", speed: 0.7 },
  { right: '><{{{o>', left: '<o}}}><', speed: 0.35 },
];

function setup({ W, H, seed }) {
  const rand = rng(seed);
  const fish = [];
  const count = Math.max(3, Math.floor((W * H) / 120));
  for (let i = 0; i < count; i++) {
    const sp = SPECIES[Math.floor(rand() * SPECIES.length)];
    fish.push({
      sp,
      x0: rand() * W,
      y: 2 + Math.floor(rand() * (H - 6)),
      dir: rand() < 0.5 ? 1 : -1,
      speed: sp.speed * (0.7 + rand() * 0.6),
      bob: rand() * 6.28,
    });
  }
  const weeds = [];
  for (let x = 1; x < W - 1; x += 4 + Math.floor(rand() * 7)) weeds.push({ x, h: 2 + Math.floor(rand() * (H / 3)), phase: rand() * 6.28 });
  const vents = [Math.floor(rand() * W), Math.floor(rand() * W)];
  const sand = Array.from({ length: W }, () => '._,.~'[Math.floor(rand() * 5)]);
  return { fish, weeds, vents, sand, rand };
}

// position of a fish at time t: it swims across, wraps off-screen, and turns at the far side
function fishAt(f, t, W) {
  const span = W + f.sp.right.length * 2;
  const travel = f.x0 + t * f.speed;
  const lap = Math.floor(travel / span);
  const dir = lap % 2 === 0 ? f.dir : -f.dir;
  const along = travel % span;
  const x = dir === 1 ? along - f.sp.right.length : W - along;
  return { x: Math.round(x), dir };
}

function aquarium(ctx, t = (ctx.seed % 50) * 3) {
  const { W, H } = ctx;
  const world = setup(ctx);
  const g = grid(W, H);
  // surface
  for (let x = 0; x < W; x++) g[0][x] = (x + Math.floor(t / 2)) % 7 === 0 ? '^' : '~';
  // sand and a castle
  for (let x = 0; x < W; x++) g[H - 1][x] = world.sand[x];

  // seaweed
  for (const w of world.weeds)
    for (let k = 0; k < w.h; k++) {
      const sway = Math.round(Math.sin(t * 0.15 + w.phase + k * 0.6) * 0.8);
      g.put(w.x + sway, H - 2 - k, k % 2 ? ')' : '(');
    }
  // bubbles from two vents
  for (const vx of world.vents)
    for (let b = 0; b < 4; b++) {
      const age = (t + b * 5) % (H - 1);
      g.put(vx + Math.round(Math.sin((t + b) * 0.7)), H - 2 - age, age > H / 2 ? 'O' : age > 2 ? 'o' : '.');
    }
  // a crab walking back and forth on the sand
  const crabX = Math.round((W - 6) * (0.5 + 0.5 * Math.sin(t * 0.05)));
  [...'(V)(o,,o)(V)'].forEach((c, i) => g.put(crabX + i, H - 2, c));
  // the castle stands in front of the weeds and the crab
  const cx = Math.floor(W * 0.7);
  const castle = ['  |>   ', ' [_]   ', '|_||_| ', '|_ _ | '];
  castle.forEach((row, i) => [...row].forEach((c, j) => g.put(cx + j, H - 1 - castle.length + i, c)));
  // fish
  for (const f of world.fish) {
    const { x, dir } = fishAt(f, t, W);
    const y = f.y + Math.round(Math.sin(t * 0.1 + f.bob) * 0.6);
    [...(dir === 1 ? f.sp.right : f.sp.left)].forEach((c, i) => g.put(x + i, y, c));
  }
  return g.lines();
}

module.exports = aquarium;
