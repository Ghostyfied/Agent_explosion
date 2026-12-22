'use strict';
// Fireworks over the night city: rockets rise, burst into sparks that fall and fade.
// fireworks(ctx, t) draws frame t; the whole show is replayed from the seed each time,
// so any frame can be drawn on its own (and the same seed gives the same show).
const { rng } = require('./core');
const { city } = require('./scenes');

const FADE = '@*+:.'; // a spark's look as it ages

// A running show: advance(t) steps it forward to time t, keeping its state, so an animation
// pays for one step per frame; asking for an earlier t starts the show again from 0.
function createShow({ W, H, seed }) {
  let rand, sparks, rockets, step;
  const reset = () => {
    rand = rng(seed * 101 + 3);
    sparks = [];
    rockets = [];
    step = -1;
  };
  reset();
  const g = 0.035; // gravity, rows per step squared
  const advance = (t) => {
    if (t < step) reset();
    while (step < t) {
      step++;
    // launch now and then
    if (rand() < 0.14 || step === 0) {
      rockets.push({ x: 4 + rand() * (W - 8), y: H - 1, vy: -(H / 14) * (0.9 + rand() * 0.4), fuse: 6 + Math.floor(rand() * 8), kind: Math.floor(rand() * 3) });
    }
    for (const r of rockets) {
      r.y += r.vy;
      r.vy += g;
      r.fuse--;
      if (r.fuse <= 0 || r.vy >= 0) {
        // burst: a ring (kind 0), a willow that droops (1), or a crackling cluster (2)
        const n = 18 + Math.floor(rand() * 14);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 2 * Math.PI + rand() * 0.2;
          const speed = r.kind === 2 ? rand() * 1.2 : 0.9 + rand() * 0.2;
          sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * speed * 2, vy: Math.sin(a) * speed, age: 0, life: r.kind === 1 ? 30 : 18, drag: r.kind === 1 ? 0.9 : 0.94 });
        }
        r.dead = true;
      }
    }
    for (let i = rockets.length - 1; i >= 0; i--) if (rockets[i].dead) rockets.splice(i, 1);
    for (const s of sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vx *= s.drag;
      s.vy = s.vy * s.drag + g;
      s.age++;
    }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].age > sparks[i].life) sparks.splice(i, 1);
    }
    return { sparks, rockets };
  };
  return { advance };
}

const shows = new Map(); // one running show per canvas and seed

function fireworks(ctx, t = 60) {
  const { W, H } = ctx;
  const lines = city(ctx).map((l) => [...l]);
  const key = `${W}x${H}:${ctx.seed}`;
  if (!shows.has(key)) shows.set(key, createShow(ctx));
  const { sparks, rockets } = shows.get(key).advance(t);
  // the skyline: the first row in each column that belongs to a building or the street
  const sky = Array.from({ length: W }, (_, x) => {
    let y = 0;
    while (y < H && ' .(*'.includes(lines[y][x])) y++;
    return y;
  });
  // the city's stars fade behind the show (only in the sky: lit windows stay lit)
  for (let x = 0; x < W; x++) for (let y = 0; y < sky[x]; y++) if (lines[y][x] === '*' || lines[y][x] === '.') lines[y][x] = lines[y][x] === '*' ? '.' : ' ';
  const put = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x >= 0 && x < W && y >= 0 && y < sky[x]) lines[y][x] = c; // only in the sky, behind the city
  };
  for (const r of rockets) {
    put(r.x, r.y, '^');
    put(r.x, r.y + 1, "'");
  }
  for (const s of sparks) put(s.x, s.y, FADE[Math.min(FADE.length - 1, Math.floor((s.age / (s.life + 1)) * FADE.length))]);
  const out = lines.map((r) => r.join(''));
  out.kind = 'fireworks';
  return out;
}

module.exports = fireworks;
