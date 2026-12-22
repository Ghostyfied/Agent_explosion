// models.js: six small models of emergence, shared by the page (globalThis.Emergence)
// and the tests (module.exports). Plain JavaScript, no dependencies. Every model is
// seeded, so a run can be repeated exactly.
'use strict';

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const TAU = Math.PI * 2;

// 1. Flocking: the Vicsek model. Each particle moves at constant speed and takes
// the average heading of its neighbours within radius r, plus random noise of
// amplitude eta (radians, uniform in [-eta/2, eta/2]). Order parameter: the
// length of the mean heading vector, 1 = all aligned, ~0 = disordered.
function vicsek({ n = 300, L = 25, r = 1, v = 0.03, eta = 0.5, seed = 1 } = {}) {
  const rand = rng(seed);
  const p = Array.from({ length: n }, () => ({ x: rand() * L, y: rand() * L, th: rand() * TAU }));
  const s = { p, L, r, v, eta, rand, n };
  s.step = () => {
    const cell = s.r, cols = Math.max(1, Math.floor(s.L / cell)), grid = new Map();
    for (let i = 0; i < s.p.length; i++) { const k = (Math.floor(s.p[i].x / cell) % cols) + ',' + (Math.floor(s.p[i].y / cell) % cols); (grid.get(k) || grid.set(k, []).get(k)).push(i); }
    const nth = s.p.map((a) => {
      let sx = 0, sy = 0;
      const gx = Math.floor(a.x / cell), gy = Math.floor(a.y / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const j of grid.get((((gx + dx) % cols) + cols) % cols + ',' + ((((gy + dy) % cols) + cols) % cols)) || []) {
          const b = s.p[j];
          let ddx = Math.abs(b.x - a.x), ddy = Math.abs(b.y - a.y);
          ddx = Math.min(ddx, s.L - ddx); ddy = Math.min(ddy, s.L - ddy);
          if (ddx * ddx + ddy * ddy <= s.r * s.r) { sx += Math.cos(b.th); sy += Math.sin(b.th); }
        }
      }
      return Math.atan2(sy, sx) + (s.rand() - 0.5) * s.eta;
    });
    s.p.forEach((a, i) => { a.th = nth[i]; a.x = (a.x + s.v * Math.cos(a.th) + s.L) % s.L; a.y = (a.y + s.v * Math.sin(a.th) + s.L) % s.L; });
  };
  s.order = () => { let cx = 0, cy = 0; for (const a of s.p) { cx += Math.cos(a.th); cy += Math.sin(a.th); } return Math.hypot(cx, cy) / s.p.length; };
  return s;
}

// 2. Fireflies: the Kuramoto model. Oscillators with natural frequencies drawn
// from a normal distribution (spread sigma) pull on each other's phases with
// coupling K. Order parameter r = |mean of e^(i*phase)|. For a normal
// distribution the theory gives sync above Kc = 2 / (pi * g(0)) = sigma * sqrt(8 / pi).
function kuramoto({ n = 200, K = 1, sigma = 0.5, dt = 0.05, seed = 1 } = {}) {
  const rand = rng(seed);
  const gauss = () => { const u = Math.max(rand(), 1e-12), w = rand(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * w); };
  const s = { th: Array.from({ length: n }, () => rand() * TAU), w: Array.from({ length: n }, () => gauss() * sigma), K, dt, n };
  s.meanField = () => { let cx = 0, cy = 0; for (const t of s.th) { cx += Math.cos(t); cy += Math.sin(t); } return { r: Math.hypot(cx, cy) / s.th.length, psi: Math.atan2(cy, cx) }; };
  s.step = () => {
    const { r, psi } = s.meanField();
    for (let i = 0; i < s.th.length; i++) s.th[i] = (s.th[i] + s.dt * (s.w[i] + s.K * r * Math.sin(psi - s.th[i])) + TAU) % TAU;
  };
  s.order = () => s.meanField().r;
  s.critical = () => sigma * Math.sqrt(8 / Math.PI);
  return s;
}

// 3. Phantom traffic jams: the Nagel-Schreckenberg cellular automaton on a ring
// road of L cells. Each step every car (1) speeds up by 1 up to vmax, (2) slows to
// the gap ahead, (3) with probability p slows by 1 more (dawdling), (4) moves.
// Flow = cars passing a point per step = density * mean speed.
function nasch({ L = 200, density = 0.15, vmax = 5, p = 0.3, seed = 1 } = {}) {
  const rand = rng(seed);
  const n = Math.max(1, Math.round(L * density));
  // Place the cars on n distinct random cells (a Fisher-Yates shuffle, so the
  // placement is truly uniform and the same in every JavaScript engine).
  const all = Array.from({ length: L }, (_, i) => i);
  for (let i = L - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  const cells = all.slice(0, n).sort((a, b) => a - b);
  const s = { cars: cells.map((x) => ({ x, v: 0 })), L, vmax, p, rand, t: 0 };
  s.step = () => {
    const c = s.cars, m = c.length;
    for (let i = 0; i < m; i++) {
      const a = c[i], b = c[(i + 1) % m];
      const gap = (b.x - a.x - 1 + s.L) % s.L + (m === 1 ? s.L : 0);
      a.v = Math.min(a.v + 1, s.vmax, gap);
      if (a.v > 0 && s.rand() < s.p) a.v--;
    }
    for (const a of c) a.x = (a.x + a.v) % s.L;
    c.sort((a, b) => a.x - b.x);
    s.t++;
  };
  s.meanSpeed = () => s.cars.reduce((t, a) => t + a.v, 0) / s.cars.length;
  s.flow = () => (s.cars.length / s.L) * s.meanSpeed();
  s.stopped = () => s.cars.filter((a) => a.v === 0).length / s.cars.length;
  return s;
}

// 4. Avalanches: the Bak-Tang-Wiesenfeld sandpile. Grains drop on random cells of
// an N x N grid; a cell holding 4 or more topples, sending one grain to each
// neighbour (grains over the edge are lost). One dropped grain can set off an
// avalanche of any size; at the critical state sizes follow a power law.
function sandpile({ N = 50, seed = 1 } = {}) {
  const rand = rng(seed);
  const s = { N, z: new Uint8Array(N * N), sizes: [], rand };
  s.drop = (i = Math.floor(s.rand() * N * N)) => {
    s.z[i]++;
    let size = 0;
    const stack = [i];
    while (stack.length) {
      const k = stack.pop();
      if (s.z[k] < 4) continue;
      s.z[k] -= 4; size++;
      const x = k % N, y = (k - x) / N;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const j = ny * N + nx;
        s.z[j]++;
        if (s.z[j] >= 4) stack.push(j);
      }
      if (s.z[k] >= 4) stack.push(k);
    }
    s.sizes.push(size);
    return size;
  };
  s.mean = () => s.z.reduce((a, b) => a + b, 0) / (N * N);
  return s;
}

// 5. Slime mould networks: Jones's agent model of Physarum. Thousands of agents
// walk a grid of "chemical"; each senses ahead-left, ahead, ahead-right at
// sensor angle SA and distance SO, turns toward the strongest, moves, and
// deposits. The trail diffuses and decays. From this, transport-like networks form.
function physarum({ W = 160, H = 100, n = 3000, SA = Math.PI / 4, RA = Math.PI / 4, SO = 9, deposit = 5, decay = 0.9, diffuse = 1, seed = 1 } = {}) {
  const rand = rng(seed);
  const s = { W, H, SA, RA, SO, deposit, decay, diffuse, trail: new Float32Array(W * H), next: new Float32Array(W * H), rand,
    a: Array.from({ length: n }, () => ({ x: rand() * W, y: rand() * H, h: rand() * TAU })) };
  const at = (x, y) => s.trail[((Math.floor(y) % H + H) % H) * W + ((Math.floor(x) % W + W) % W)];
  s.step = () => {
    for (const a of s.a) {
      const f = at(a.x + Math.cos(a.h) * s.SO, a.y + Math.sin(a.h) * s.SO);
      const l = at(a.x + Math.cos(a.h - s.SA) * s.SO, a.y + Math.sin(a.h - s.SA) * s.SO);
      const r = at(a.x + Math.cos(a.h + s.SA) * s.SO, a.y + Math.sin(a.h + s.SA) * s.SO);
      if (f >= l && f >= r) { /* keep going */ } else if (l > r) a.h -= s.RA; else if (r > l) a.h += s.RA; else a.h += (s.rand() < 0.5 ? -1 : 1) * s.RA;
      a.x = (a.x + Math.cos(a.h) + W) % W; a.y = (a.y + Math.sin(a.h) + H) % H;
      s.trail[Math.floor(a.y) * W + Math.floor(a.x)] += s.deposit;
    }
    // Diffusion (a blend toward the 3x3 mean), then decay.
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let t = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) t += s.trail[((y + dy + H) % H) * W + ((x + dx + W) % W)];
      s.next[y * W + x] = ((1 - s.diffuse) * s.trail[y * W + x] + s.diffuse * (t / 9)) * s.decay; // diffuse 1 = full 3x3 mean
    }
    [s.trail, s.next] = [s.next, s.trail];
  };
  // How concentrated the trail is: the share of all chemical held by the
  // richest 10% of cells (0.1 for an even spread, near 1 for thin veins).
  s.concentration = () => {
    const v = Array.from(s.trail).sort((a, b) => b - a), tot = v.reduce((a, b) => a + b, 0) || 1;
    return v.slice(0, Math.floor(v.length / 10)).reduce((a, b) => a + b, 0) / tot;
  };
  return s;
}

// 6. Segregation from mild preferences: Schelling's model. Two kinds of agents
// on a grid with some empty cells. An agent is content if at least a share
// `want` of its occupied neighbours are its own kind; discontent agents move to a
// random empty cell. Segregation index: the mean share of same-kind neighbours.
function schelling({ N = 50, empty = 0.1, want = 0.3, seed = 1 } = {}) {
  const rand = rng(seed);
  const g = new Int8Array(N * N);
  for (let i = 0; i < g.length; i++) { const u = rand(); g[i] = u < empty ? 0 : u < empty + (1 - empty) / 2 ? 1 : 2; }
  const s = { N, g, want, rand };
  const nb = (i) => { const x = i % N, y = (i - x) / N, out = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; out.push(((y + dy + N) % N) * N + ((x + dx + N) % N)); } return out; };
  s.share = (i) => { let same = 0, all = 0; for (const j of nb(i)) if (s.g[j]) { all++; if (s.g[j] === s.g[i]) same++; } return all ? same / all : 1; };
  s.step = () => {
    const unhappy = [], empties = [];
    for (let i = 0; i < g.length; i++) { if (!s.g[i]) empties.push(i); else if (s.share(i) < s.want) unhappy.push(i); }
    for (let k = unhappy.length - 1; k > 0; k--) { const j = Math.floor(s.rand() * (k + 1)); [unhappy[k], unhappy[j]] = [unhappy[j], unhappy[k]]; }
    for (const i of unhappy) {
      if (!empties.length) break;
      const e = Math.floor(s.rand() * empties.length), to = empties[e];
      s.g[to] = s.g[i]; s.g[i] = 0; empties[e] = i;
    }
    return unhappy.length;
  };
  s.segregation = () => { let t = 0, c = 0; for (let i = 0; i < g.length; i++) if (s.g[i]) { t += s.share(i); c++; } return t / c; };
  s.unhappy = () => { let u = 0, c = 0; for (let i = 0; i < g.length; i++) if (s.g[i]) { c++; if (s.share(i) < s.want) u++; } return u / c; };
  return s;
}

// 7. Turing patterns: the Gray-Scott reaction-diffusion model. Two chemicals
// spread at different speeds; V feeds on U (U + 2V -> 3V), U is fed in at rate F
// and V removed at rate F + k. From a nearly uniform start, spots, stripes or
// mazes appear, depending on F and k.
function grayscott({ N = 128, F = 0.037, k = 0.06, Du = 0.2, Dv = 0.1, seed = 1 } = {}) {
  const rand = rng(seed);
  const s = { N, F, k, Du, Dv, u: new Float32Array(N * N).fill(1), v: new Float32Array(N * N), u2: new Float32Array(N * N), v2: new Float32Array(N * N) };
  // A few small square seeds of V in a sea of U, plus a little noise.
  for (let q = 0; q < 12; q++) {
    const cx = Math.floor(rand() * N), cy = Math.floor(rand() * N);
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const i = ((cy + dy + N) % N) * N + ((cx + dx + N) % N); s.u[i] = 0.5; s.v[i] = 0.25; }
  }
  for (let i = 0; i < N * N; i++) s.v[i] += rand() * 0.01;
  s.step = () => {
    const { u, v, u2, v2 } = s;
    for (let y = 0; y < N; y++) {
      const ym = ((y - 1 + N) % N) * N, y0 = y * N, yp = ((y + 1) % N) * N;
      for (let x = 0; x < N; x++) {
        const xm = (x - 1 + N) % N, xp = (x + 1) % N, i = y0 + x;
        const lu = u[ym + x] + u[yp + x] + u[y0 + xm] + u[y0 + xp] - 4 * u[i];
        const lv = v[ym + x] + v[yp + x] + v[y0 + xm] + v[y0 + xp] - 4 * v[i];
        const uvv = u[i] * v[i] * v[i];
        u2[i] = u[i] + s.Du * lu - uvv + s.F * (1 - u[i]);
        v2[i] = v[i] + s.Dv * lv + uvv - (s.F + s.k) * v[i];
      }
    }
    s.u = u2; s.v = v2; s.u2 = u; s.v2 = v;
  };
  // Pattern measures: the share of the ground where V is high, and how many
  // separate patches of it there are (many small = spots, few large = stripes or a maze).
  s.cover = () => { let c = 0; for (const x of s.v) if (x > 0.2) c++; return c / (N * N); };
  s.patches = () => {
    const seen = new Uint8Array(N * N); let n = 0;
    for (let i = 0; i < N * N; i++) {
      if (seen[i] || s.v[i] <= 0.2) continue;
      n++; const stack = [i]; seen[i] = 1;
      while (stack.length) { const j = stack.pop(), x = j % N, y = (j - x) / N; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = ((y + dy + N) % N) * N + ((x + dx + N) % N); if (!seen[m] && s.v[m] > 0.2) { seen[m] = 1; stack.push(m); } } }
    }
    return n;
  };
  // A name for the pattern, from the mean size of a dark patch (in cells):
  // thresholds read off runs of this model (see models.test.js).
  s.kind = () => {
    const cov = s.cover(), p = s.patches(), area = p ? (cov * N * N) / p : 0;
    if (cov > 0.9) return 'covered all over';
    if (!p || cov < 0.03) return 'fading away';
    if (area > 1500) return 'a maze';
    if (area > 150) return 'worms (short stripes)';
    return 'spots';
  };
  return s;
}

// 8. Ant trails: the double bridge. Ants walk from nest to food over a bridge
// that forks into a short and a long branch, and back. At each fork an ant picks
// a branch with Deneubourg's choice rule, P(A) = (k + A)^n / ((k + A)^n + (k + B)^n),
// where A and B are the scent on each branch at that end of the bridge. It marks
// the branch where it enters and again where it leaves, so ants on the short
// branch mark its far end sooner, and the first ants coming back follow them.
function antbridge({ shortLen = 20, longLen = 40, k = 20, n = 2, rate = 0.5, evap = 0.001, scent = [0, 0], seed = 1 } = {}) {
  const rand = rng(seed);
  // ph[end][branch]: scent at the nest end (0) and the food end (1) of each branch.
  const s = { shortLen, longLen, k, n, rate, evap, ph: [[scent[0], scent[1]], [scent[0], scent[1]]], ants: [], choices: [], rand, t: 0 };
  const choose = (end) => {
    const A = s.ph[end][0], B = s.ph[end][1];
    const a = (s.k + A) ** s.n, b = (s.k + B) ** s.n;
    const br = s.rand() < a / (a + b) ? 0 : 1;
    s.ph[end][br] += 1;
    if (end === 0) s.choices.push(br);
    return br;
  };
  s.step = () => {
    if (s.rand() < s.rate) s.ants.push({ br: choose(0), pos: 0, back: false });
    for (const a of s.ants) {
      a.pos++;
      if (a.pos >= (a.br === 0 ? s.shortLen : s.longLen)) {
        const end = a.back ? 0 : 1; // the end it has just reached
        s.ph[end][a.br] += 1;
        if (!a.back) { a.back = true; a.pos = 0; a.br = choose(1); } else a.done = true;
      }
    }
    s.ants = s.ants.filter((a) => !a.done);
    for (const e of s.ph) { e[0] *= 1 - s.evap; e[1] *= 1 - s.evap; }
    s.t++;
  };
  // Total scent on each branch (both ends), for drawing.
  s.scent = () => [s.ph[0][0] + s.ph[1][0], s.ph[0][1] + s.ph[1][1]];
  // Share of the last `last` choices at the nest that went to branch 0 (the short one).
  s.shortShare = (last = 200) => { const c = s.choices.slice(-last); return c.length ? c.filter((b) => b === 0).length / c.length : 0.5; };
  return s;
}

const Emergence = { rng, vicsek, kuramoto, nasch, sandpile, physarum, schelling, grayscott, antbridge };
if (typeof module !== 'undefined') module.exports = Emergence; else globalThis.Emergence = Emergence;
