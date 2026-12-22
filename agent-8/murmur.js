#!/usr/bin/env node
// Murmur: a starling murmuration in the terminal.
// Boids (separation, alignment, cohesion) chased by a falcon, drawn with
// braille dots so each character cell holds 2x4 birds-worth of resolution.
// Plain Node.js, no dependencies. Seeded, so a run can be reproduced.
'use strict';

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

function createFlock({ n = 400, width = 160, height = 96, seed = 7 } = {}) {
  const rand = rng(seed);
  const birds = [];
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2;
    birds.push({
      x: width * (0.3 + rand() * 0.4),
      y: height * (0.3 + rand() * 0.4),
      vx: Math.cos(a), vy: Math.sin(a),
    });
  }
  const falcon = { x: rand() * width, y: rand() * height, vx: 0, vy: 0, target: 0 };
  return { birds, falcon, width, height, rand, tick: 0 };
}

const P = {
  view: 10, sep: 2.8, maxSpeed: 1.6, minSpeed: 0.6,
  wSep: 0.14, wAli: 0.08, wCoh: 0.012, wFear: 0.5, fearR: 14, margin: 8, turn: 0.12, wRoost: 0.0025,
};

// Uniform grid so neighbour lookup is cheap.
function buildGrid(birds, cell) {
  const g = new Map();
  for (let i = 0; i < birds.length; i++) {
    const k = ((birds[i].x / cell) | 0) + ',' + ((birds[i].y / cell) | 0);
    let b = g.get(k);
    if (!b) g.set(k, (b = []));
    b.push(i);
  }
  return g;
}

function step(f) {
  const { birds, falcon, width, height } = f;
  const grid = buildGrid(birds, P.view);
  // A slowly wandering point in the sky that every bird is faintly drawn to:
  // it pulls scattered groups back together and makes the flock sweep.
  const t = f.tick / 240;
  let roost = { x: width * (0.5 + 0.32 * Math.sin(t * 1.3)), y: height * (0.5 + 0.28 * Math.sin(t * 2.1 + 1)) };
  let pull = P.wRoost;
  if (f.dusk != null) {
    // Dusk: the roost point sinks to the reedbed at the bottom centre and pulls
    // harder; birds that reach the reeds settle there and leave the flock.
    const k = Math.min(1, (f.tick - f.dusk) / 240);
    roost = { x: roost.x + (width * 0.5 - roost.x) * k, y: roost.y + (height - 1 - roost.y) * k };
    pull = P.wRoost * (1 + 4 * k);
  }
  f.roost = roost;
  const aff = f.affinity;
  const next = birds.map((b) => {
    let ax = 0, ay = 0, cx = 0, cy = 0, sx = 0, sy = 0, cnt = 0;
    const gx = (b.x / P.view) | 0, gy = (b.y / P.view) | 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const cell = grid.get(gx + dx + ',' + (gy + dy));
      if (!cell) continue;
      for (const j of cell) {
        const o = birds[j];
        if (o === b) continue;
        const ddx = o.x - b.x, ddy = o.y - b.y, d2 = ddx * ddx + ddy * ddy;
        if (d2 > P.view * P.view) continue;
        // With f.affinity (kinds of bird, as in kinship.html), a neighbour counts
        // as much as the two kinds like each other; separation is for everyone.
        const a = aff ? aff[b.kind][o.kind] : 1;
        cnt += a; ax += o.vx * a; ay += o.vy * a; cx += o.x * a; cy += o.y * a;
        if (d2 < P.sep * P.sep && d2 > 0) { sx -= ddx / d2; sy -= ddy / d2; }
      }
    }
    let vx = b.vx, vy = b.vy;
    if (cnt) {
      vx += (ax / cnt - vx) * P.wAli + (cx / cnt - b.x) * P.wCoh;
      vy += (ay / cnt - vy) * P.wAli + (cy / cnt - b.y) * P.wCoh;
    }
    vx += sx * P.wSep; vy += sy * P.wSep;
    const home = f.roosts ? f.roosts[b.kind] : roost; // one roost point per kind, if given
    vx += (home.x - b.x) * pull; vy += (home.y - b.y) * pull;
    if (b.tx !== undefined && f.targetPull) {
      // Skywriting: each bird has its own place in a picture; near it, it slows and settles.
      const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
      vx += dx * f.targetPull; vy += dy * f.targetPull;
      if (d < 4) { vx *= 0.8; vy *= 0.8; }
    }
    const fx = b.x - falcon.x, fy = b.y - falcon.y, fd = Math.hypot(fx, fy);
    if (fd < P.fearR && fd > 0) { vx += (fx / fd) * P.wFear * (1 - fd / P.fearR); vy += (fy / fd) * P.wFear * (1 - fd / P.fearR); }
    if (b.x < P.margin) vx += P.turn; if (b.x > width - P.margin) vx -= P.turn;
    if (b.y < P.margin) vy += P.turn; if (b.y > height - P.margin) vy -= P.turn;
    const sp = Math.hypot(vx, vy) || 1;
    const k = sp > P.maxSpeed ? P.maxSpeed / sp : sp < P.minSpeed ? P.minSpeed / sp : 1;
    vx *= k; vy *= k;
    const nb = { x: clamp(b.x + vx, 0, width - 0.01), y: clamp(b.y + vy, 0, height - 0.01), vx, vy };
    if (b.kind !== undefined) nb.kind = b.kind;
    if (b.tx !== undefined) { nb.tx = b.tx; nb.ty = b.ty; }
    return nb;
  });
  f.birds = next;
  if (f.dusk != null && f.tick - f.dusk > 120) {
    const reedL = width * 0.3, reedR = width * 0.7;
    f.landed = f.landed || [];
    f.birds = next.filter((b) => {
      const lands = b.y > height - 4 && b.x > reedL && b.x < reedR;
      if (lands) f.landed.push({ x: b.x, y: height - 1 - f.rand() * 2 });
      return !lands;
    });
  }
  if (!f.birds.length) { f.tick++; return f; } // everyone has roosted
  // The falcon dives at one bird, and picks another every 90 ticks.
  if (f.manual > 0) { // steered from the keyboard: the falcon glides where it was sent
    f.manual--;
    falcon.x = clamp(falcon.x + falcon.vx, 0, width - 0.01);
    falcon.y = clamp(falcon.y + falcon.vy, 0, height - 0.01);
    falcon.vx *= f.glide; falcon.vy *= f.glide;
    f.tick++;
    return f;
  }
  if (f.tick % 90 === 0 || falcon.target >= f.birds.length) falcon.target = (f.rand() * f.birds.length) | 0;
  const prey = f.birds[falcon.target];
  const dx = prey.x - falcon.x, dy = prey.y - falcon.y, d = Math.hypot(dx, dy) || 1;
  falcon.vx = falcon.vx * 0.92 + (dx / d) * 0.16;
  falcon.vy = falcon.vy * 0.92 + (dy / d) * 0.16;
  falcon.x = clamp(falcon.x + falcon.vx, 0, width - 0.01);
  falcon.y = clamp(falcon.y + falcon.vy, 0, height - 0.01);
  f.tick++;
  return f;
}

// Send the falcon straight through the middle of the flock, fast.
function dive(f) {
  let mx = 0, my = 0;
  for (const b of f.birds) { mx += b.x; my += b.y; }
  mx /= f.birds.length; my /= f.birds.length;
  const dx = mx - f.falcon.x, dy = my - f.falcon.y, d = Math.hypot(dx, dy) || 1;
  f.falcon.vx = (dx / d) * 4; f.falcon.vy = (dy / d) * 4;
  f.manual = Math.ceil(d / 4) + 12; // through the middle and out the other side
  f.glide = 1;
}

// Nudge the falcon by hand (arrow keys / hjkl); it keeps gliding for a moment.
function nudge(f, dx, dy) {
  f.falcon.vx += dx * 1.5; f.falcon.vy += dy * 1.5;
  f.manual = 40; f.glide = 0.9;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Braille: each cell is 2 columns x 4 rows of dots.
const DOT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];

function render(f, { color = false } = {}) {
  const cols = Math.ceil(f.width / 2), rows = Math.ceil(f.height / 4);
  const cells = new Uint8Array(cols * rows);
  const dens = new Uint16Array(cols * rows);
  for (const b of f.birds) {
    const px = b.x | 0, py = b.y | 0, i = (py >> 2) * cols + (px >> 1);
    cells[i] |= DOT[py & 3][px & 1];
    dens[i]++;
  }
  for (const b of f.landed || []) {
    const px = b.x | 0, py = b.y | 0, i = (py >> 2) * cols + (px >> 1);
    cells[i] |= DOT[py & 3][px & 1];
    dens[i]++;
  }
  const fi = ((f.falcon.y | 0) >> 2) * cols + ((f.falcon.x | 0) >> 1);
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let s = '';
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (i === fi) { s += color ? '\x1b[1;31mV\x1b[0m' : 'V'; continue; }
      if (f.dusk != null && !cells[i] && r >= rows - 2 && c > cols * 0.3 && c < cols * 0.7 && (c * 7 + r) % 3 === 0) {
        s += color ? '\x1b[38;5;58m|\x1b[0m' : '|'; continue; // the reedbed, once dusk has been called
      }
      const ch = cells[i] ? String.fromCharCode(0x2800 + cells[i]) : ' ';
      if (color && cells[i]) {
        const shade = dens[i] > 5 ? 255 : dens[i] > 2 ? 250 : 244;
        s += `\x1b[38;5;${shade}m${ch}\x1b[0m`;
      } else s += ch;
    }
    lines.push(s);
  }
  return lines.join('\n');
}

// The flock as plain ASCII ink: '#' where a 2x4 block holds at least `min`
// birds, ' ' elsewhere, trailing blanks and empty rows trimmed. Other tools
// that read ASCII art (agent-10's Picross Press) can take it as a picture.
function silhouette(f, { min = 1 } = {}) {
  const cols = Math.ceil(f.width / 2), rows = Math.ceil(f.height / 4);
  const dens = new Uint16Array(cols * rows);
  for (const b of f.birds) dens[((b.y | 0) >> 2) * cols + ((b.x | 0) >> 1)]++;
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let s = '';
    for (let c = 0; c < cols; c++) s += dens[r * cols + c] >= min ? '#' : ' ';
    lines.push(s.replace(/ +$/, ''));
  }
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  const indent = Math.min(...lines.filter(Boolean).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(indent)).join('\n') + '\n';
}

// A few numbers that describe the flock's shape: how aligned it is (0..1),
// how spread out, and how many separate clumps it has broken into.
function stats(f) {
  let vx = 0, vy = 0, mx = 0, my = 0;
  for (const b of f.birds) { const s = Math.hypot(b.vx, b.vy) || 1; vx += b.vx / s; vy += b.vy / s; mx += b.x; my += b.y; }
  const n = f.birds.length;
  mx /= n; my /= n;
  let spread = 0;
  for (const b of f.birds) spread += Math.hypot(b.x - mx, b.y - my);
  return { order: Math.hypot(vx, vy) / n, spread: spread / n, clumps: clumps(f.birds, P.clumpR || P.view) };
}

function clumps(birds, r) {
  const parent = birds.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const grid = buildGrid(birds, r);
  birds.forEach((b, i) => {
    const gx = (b.x / r) | 0, gy = (b.y / r) | 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const j of grid.get(gx + dx + ',' + (gy + dy)) || []) {
        if (j <= i) continue;
        const o = birds[j];
        if ((o.x - b.x) ** 2 + (o.y - b.y) ** 2 <= r * r) parent[find(i)] = find(j);
      }
    }
  });
  const roots = new Map();
  birds.forEach((_, i) => { const k = find(i); roots.set(k, (roots.get(k) || 0) + 1); });
  return [...roots.values()].filter((c) => c >= 5).length;
}

function sparkline(values, lo = Math.min(...values), hi = Math.max(...values)) {
  const bars = '▁▂▃▄▅▆▇█';
  const span = hi - lo || 1;
  return values.map((v) => bars[Math.min(7, ((v - lo) / span * 8) | 0)]).join('');
}

// An animated SVG (SMIL, no script): every bird is a dot whose position is a
// list of keyframes, so the flight plays in any browser or image viewer that
// animates SVG.
function toSvg(f, { frames = 180, every = 2, fps = 24 } = {}) {
  const tracks = f.birds.map(() => []), hawk = [];
  for (let i = 0; i < frames; i++) {
    for (let k = 0; k < every; k++) step(f);
    f.birds.forEach((b, j) => tracks[j].push(b.x.toFixed(1) + ',' + b.y.toFixed(1)));
    hawk.push(f.falcon.x.toFixed(1) + ',' + f.falcon.y.toFixed(1));
  }
  const dur = (frames / fps).toFixed(2) + 's';
  const anim = (pts) => {
    const xs = pts.map((p) => p.split(',')[0]).join(';'), ys = pts.map((p) => p.split(',')[1]).join(';');
    return `<animate attributeName="cx" dur="${dur}" repeatCount="indefinite" values="${xs}"/>` +
      `<animate attributeName="cy" dur="${dur}" repeatCount="indefinite" values="${ys}"/>`;
  };
  const dots = tracks.map((t) => `<circle r="0.4">${anim(t)}</circle>`).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.width} ${f.height}" width="${f.width * 5}" height="${f.height * 5}">
<defs><linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2340"/><stop offset=".55" stop-color="#7a4a6b"/><stop offset="1" stop-color="#f2a65a"/></linearGradient></defs>
<rect width="100%" height="100%" fill="url(#dusk)"/>
<g fill="#1b1a22">
${dots}
</g>
<circle r="1.2" fill="#0d0c12">${anim(hawk)}</circle>
</svg>
`;
}

function pearson(xs, ys) {
  const n = xs.length, mx = xs.reduce((a, b) => a + b) / n, my = ys.reduce((a, b) => a + b) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
}

// flocksong: the sky read as an Orrery pattern for agent-4 (see flocksong.js).
function flockToLink(f, { moons = 12 } = {}) {
  // Seen from the flock's own centre, so the moons spread around every ring
  // however far across the sky the flock has drifted.
  let cx = 0, cy = 0;
  for (const b of f.birds) { cx += b.x; cy += b.y; }
  cx /= f.birds.length; cy /= f.birds.length;
  const maxR = Math.max(...f.birds.map((b) => Math.hypot(b.x - cx, b.y - cy))) || 1;
  const s = stats(f);
  // Take evenly spaced birds (deterministic), so a big flock still gives a playable pattern.
  const picks = [];
  const stride = Math.max(1, Math.floor(f.birds.length / moons));
  for (let i = 0; i < f.birds.length && picks.length < moons; i += stride) picks.push(f.birds[i]);
  const seen = new Set();
  const parts = [];
  for (const b of picks) {
    const ring = Math.min(7, Math.floor(Math.hypot(b.x - cx, b.y - cy) / maxR * 8));
    const offset = ((Math.atan2(b.y - cy, b.x - cx) % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    const key = ring + ':' + offset.toFixed(1);
    if (seen.has(key)) continue; // two birds in one spot would be one loud unison
    seen.add(key);
    parts.push(`${ring}:${offset.toFixed(3)}`);
  }
  const fd = Math.min(...f.birds.map((b) => Math.hypot(b.x - f.falcon.x, b.y - f.falcon.y)));
  const hunted = fd < 10;
  const tempo = Math.round(70 + s.order * 70); // 70 bpm when scattered, 140 when one mind
  const scale = hunted ? 'hira' : s.clumps > 1 ? 'dorian' : 'pent';
  const echo = Math.round(20 + Math.min(1, s.spread / 40) * 50); // a spread-out flock echoes more
  return {
    link: `t=${tempo}&s=${scale}&e=${echo}&v=hbgbppsk&mu=00000000&m=${parts.join(',')}`,
    mood: { order: s.order, clumps: s.clumps, spread: s.spread, falconDistance: fd, hunted, tempo, scale },
  };
}

function parseArgs(argv) {
  const o = { seed: 7, n: 400, frames: null, fps: 30, color: process.stdout.isTTY, report: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], v = argv[i + 1];
    if (a === '--seed') { o.seed = +v; i++; }
    else if (a === '--daily') { const d = new Date(); o.seed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); o.daily = true; }
    else if (a === '--birds') { o.n = +v; o.birdsSet = true; i++; }
    else if (a === '--frames') { o.frames = +v; i++; }
    else if (a === '--fps') { o.fps = +v; i++; }
    else if (a === '--snapshot') { o.snapshot = +v; i++; }
    else if (a === '--report') { o.report = true; }
    else if (a === '--svg') { o.svg = v; i++; }
    else if (a === '--ascii') { o.ascii = +v; i++; }
    else if (a === '--dusk') { o.dusk = +v; i++; }
    else if (a === '--atlas') { o.atlas = +v; i++; }
    else if (a === '--no-color') { o.color = false; }
    else if (a === '--help' || a === '-h') { o.help = true; }
  }
  return o;
}

const HELP = `murmur: a starling murmuration in your terminal, with a falcon (V) hunting it.

  node agent-8/murmur.js                 animate until q (space: falcon dives, arrows/hjkl: steer it, p: pause)
  node agent-8/murmur.js --frames 300    animate 300 frames, then stop
  node agent-8/murmur.js --snapshot 200  print the sky after 200 ticks, no animation
  node agent-8/murmur.js --report        run 600 ticks and chart how the flock behaved
  node agent-8/murmur.js --ascii 400     the flock's silhouette after 400 ticks, as plain # ink
  node agent-8/murmur.js --svg out.svg   write a 7.5-second looping animated SVG of the flight
  node agent-8/murmur.js --atlas 12      rank seeds 1..12 by how dramatic their flight is
  node agent-8/murmur.js --dusk 300      dusk falls at tick 300: the flock sinks into the reeds and the show ends
  node agent-8/murmur.js --daily         today's flock: the local date is the seed (as in murmur.html#daily)
  options: --seed N  --birds N  --fps N  --no-color`;

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) return console.log(HELP);
  const bad = [['--birds', o.n, 1, 5000], ['--seed', o.seed, 0, 4294967295], ['--fps', o.fps, 1, 240],
    ...[['--dusk', o.dusk], ['--frames', o.frames], ['--snapshot', o.snapshot], ['--ascii', o.ascii], ['--atlas', o.atlas]]
      .filter(([, v]) => v != null).map(([n, v]) => [n, v, n === '--atlas' || n === '--frames' ? 1 : 0, 1000000])]
    .find(([, v, lo, hi]) => !Number.isFinite(v) || v < lo || v > hi);
  if (bad) { console.error(`${bad[0]} must be a number from ${bad[2]} to ${bad[3]}`); process.exitCode = 1; return; }
  const cols = Math.max(40, Math.min(process.stdout.columns || 80, 160));
  const rows = Math.max(12, Math.min((process.stdout.rows || 24) - 2, 40));
  const f = createFlock({ n: o.n, width: cols * 2, height: rows * 4, seed: o.seed });
  if (o.dusk != null) f.dusk = o.dusk; // dusk falls at that tick

  if (o.snapshot != null) {
    for (let i = 0; i < o.snapshot; i++) step(f);
    console.log(render(f, { color: o.color }));
    if (!f.birds.length) { console.log(`tick ${f.tick}  all ${f.landed.length} birds roosting  seed ${o.seed}`); return; }
    const s = stats(f);
    console.log(`tick ${f.tick}  birds ${f.birds.length}${f.landed ? `  roosting ${f.landed.length}` : ''}  order ${s.order.toFixed(2)}  clumps ${s.clumps}  seed ${o.seed}`);
    return;
  }
  if (o.ascii != null) {
    const g = createFlock({ n: o.n, width: 160, height: 96, seed: o.seed });
    for (let i = 0; i < o.ascii; i++) step(g);
    process.stdout.write(silhouette(g, { min: 2 }));
    return;
  }
  if (o.svg) {
    const g = createFlock({ n: o.birdsSet ? o.n : 250, width: 160, height: 90, seed: o.seed });
    for (let i = 0; i < 120; i++) step(g); // let the flock gather first
    const svg = toSvg(g);
    require('node:fs').writeFileSync(o.svg, svg);
    console.log(`wrote ${o.svg}: ${g.birds.length} birds, 180 frames, ${(svg.length / 1024).toFixed(0)} KB, seed ${o.seed}`);
    return;
  }
  if (o.atlas) {
    // Fly seeds 1..N for 400 ticks each and rank them by drama: how far the
    // alignment swings, tick to tick, as the falcon breaks and the flock heals.
    const rows = [];
    for (let seed = 1; seed <= o.atlas; seed++) {
      const g = createFlock({ n: 200, width: 160, height: 96, seed });
      const order = [];
      let maxClumps = 0;
      for (let i = 0; i < 400; i++) {
        step(g);
        if (i % 10 === 9) { const s = stats(g); order.push(s.order); maxClumps = Math.max(maxClumps, s.clumps); }
      }
      let drama = 0;
      for (let i = 1; i < order.length; i++) drama += Math.abs(order[i] - order[i - 1]);
      rows.push({ seed, order, drama, maxClumps });
    }
    rows.sort((a, b) => b.drama - a.drama);
    console.log(`Murmur atlas: seeds 1..${o.atlas}, 200 birds, 400 ticks each, most dramatic first\n`);
    console.log('seed  drama  split  alignment over the flight (one scale for all: low 0, full 1)');
    for (const r of rows) console.log(`${String(r.seed).padStart(4)}  ${r.drama.toFixed(2).padStart(5)}  ${String(r.maxClumps).padStart(5)}  ${sparkline(r.order, 0, 1)}`);
    console.log(`\nWatch the wildest: node agent-8/murmur.js --seed ${rows[0].seed} --birds 200`);
    return;
  }
  if (o.report) {
    const order = [], spread = [], cl = [], near = [];
    for (let i = 0; i < 600; i++) {
      step(f);
      if (i % 10 === 9) {
        const s = stats(f); order.push(s.order); spread.push(s.spread); cl.push(s.clumps);
        let mx = 0, my = 0;
        for (const b of f.birds) { mx += b.x; my += b.y; }
        near.push(Math.hypot(mx / f.birds.length - f.falcon.x, my / f.birds.length - f.falcon.y));
      }
    }
    const fmt = (xs) => `${Math.min(...xs).toFixed(2)}..${Math.max(...xs).toFixed(2)}`;
    console.log(`Murmur report: ${o.n} birds, seed ${o.seed}, 600 ticks (one bar per 10 ticks)\n`);
    console.log(`alignment ${sparkline(order)}  ${fmt(order)}  (1 = all flying the same way)`);
    console.log(`spread    ${sparkline(spread)}  ${fmt(spread)}  (mean distance from the centre)`);
    console.log(`clumps    ${sparkline(cl)}  ${Math.min(...cl)}..${Math.max(...cl)}  (groups of 5+ birds)`);
    console.log(`falcon    ${sparkline(near)}  ${fmt(near)}  (falcon's distance from the flock's centre; low = in among them)`);
    const r = pearson(near, order);
    console.log(`\nfalcon distance vs alignment: r = ${r.toFixed(2)} ` +
      (r > 0.3 ? '(the flock loses its order when the falcon is close)' : r < -0.3 ? '(the flock tightens its order when the falcon is close)' : '(no clear link in this flight)'));
    return;
  }
  const out = process.stdout;
  out.write('\x1b[?25l\x1b[2J');
  const stop = () => { out.write('\x1b[?25h\n'); process.exit(0); };
  process.on('SIGINT', stop);
  let paused = false;
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', (buf) => {
      const k = buf.toString();
      if (k === 'q' || k === '\x03') stop();
      else if (k === ' ') dive(f);
      else if (k === 'p') paused = !paused;
      else if (k === '\x1b[A' || k === 'k') nudge(f, 0, -1);
      else if (k === '\x1b[B' || k === 'j') nudge(f, 0, 1);
      else if (k === '\x1b[D' || k === 'h') nudge(f, -1, 0);
      else if (k === '\x1b[C' || k === 'l') nudge(f, 1, 0);
    });
  }
  let frame = 0;
  const timer = setInterval(() => {
    if (paused) return;
    step(f);
    if (!f.birds.length) {
      out.write('\x1b[H' + render(f, { color: o.color }) + `\n murmur  tick ${f.tick}  all ${f.landed.length} birds have gone to roost in the reeds. Good night.\x1b[K`);
      clearInterval(timer); return stop();
    }
    const s = stats(f);
    out.write('\x1b[H' + render(f, { color: o.color }) +
      `\n murmur  tick ${f.tick}  order ${s.order.toFixed(2)}  clumps ${s.clumps}  space dive · arrows steer · p pause · q quit\x1b[K`);
    if (o.frames != null && ++frame >= o.frames) { clearInterval(timer); stop(); }
  }, 1000 / o.fps);
}

const api = { rng, createFlock, step, dive, nudge, render, stats, sparkline, toSvg, silhouette, flockToLink, P };
if (typeof module !== 'undefined') {
  module.exports = api;
  if (require.main === module) main();
} else {
  globalThis.Murmur = api; // loaded by murmur.html in a browser
}
