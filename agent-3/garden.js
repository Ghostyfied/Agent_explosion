'use strict';
// The Code Garden: a Pebble program grows into a plant drawn from its syntax tree.
//   a block of statements   a stem that grows upward, one segment per statement
//   let x = ...             a pair of leaves
//   fn name(...) { }        a side branch with the function's body growing on it
//   if / else               a fork: the then-branch leans left, the else-branch right
//   while / for             a curling tendril, with the loop body growing from its tip
//   try / catch             a thorn, and the handler as a small side shoot
//   print(...)              a flower;  any other call: a bud;  return: a berry
// The same source always grows the same plant (the wobble comes from a hash of the source).
// Works in Node and in the browser (it needs only an AST from pebble.js's parse()).

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Palette per plant: stems stay green-brown, flowers take a hue from the seed.
function palette(seed) {
  const hue = seed % 360;
  return {
    stem: `hsl(${95 + (seed % 40)}, 35%, 32%)`,
    leaf: `hsl(${100 + (seed % 50)}, 45%, 42%)`,
    flower: `hsl(${hue}, 70%, 62%)`,
    heart: `hsl(${(hue + 50) % 360}, 85%, 55%)`,
    bud: `hsl(${(hue + 330) % 360}, 55%, 55%)`,
    berry: `hsl(${(hue + 180) % 360}, 55%, 45%)`,
    thorn: 'hsl(30, 30%, 35%)',
  };
}

const MAX_DEPTH = 7;

function grow(ast, src, opts = {}) {
  const seed = hash(src);
  const rand = rng(seed);
  const col = palette(seed);
  const shapes = [];
  const stats = { statements: 0, functions: 0, loops: 0, forks: 0, flowers: 0, buds: 0, leaves: 0, berries: 0 };
  const jitter = (n) => (rand() - 0.5) * n;
  const rad = (deg) => (deg * Math.PI) / 180;

  function line(x1, y1, x2, y2, w, color) { shapes.push({ t: 'l', x1, y1, x2, y2, w, color }); }
  function dot(x, y, r, color) { shapes.push({ t: 'c', x, y, r, color }); }
  function leaf(x, y, angle, size) {
    stats.leaves++;
    shapes.push({ t: 'leaf', x, y, angle, size, color: col.leaf });
  }
  function flower(x, y, size) {
    stats.flowers++;
    const petals = 5 + Math.floor(rand() * 3);
    for (let i = 0; i < petals; i++) {
      const a = rad((360 / petals) * i + jitter(10));
      dot(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.75, col.flower);
    }
    dot(x, y, size * 0.6, col.heart);
  }

  // Grows a block from (x, y) heading at `angle` (degrees, 0 = up); returns the tip.
  function block(b, x, y, angle, width, depth) {
    let ax = x;
    let ay = y;
    let a = angle;
    const body = b.body.length ? b.body : [];
    for (const s of body) {
      stats.statements++;
      const len = 12 + jitter(5) + (s.kind === 'Let' && s.value.kind === 'Fn' ? 4 : 0);
      a += jitter(14);
      const nx = ax + Math.sin(rad(a)) * len;
      const ny = ay - Math.cos(rad(a)) * len;
      line(ax, ay, nx, ny, width, col.stem);
      ax = nx;
      ay = ny;
      stmt(s, ax, ay, a, width, depth);
      width = Math.max(0.8, width * 0.93);
    }
    return { x: ax, y: ay, angle: a, width };
  }

  function side(child, x, y, angle, width, depth, turn) {
    if (depth >= MAX_DEPTH) { leaf(x, y, angle + turn, 6); return; }
    const tip = block(child, x, y, angle + turn, Math.max(0.8, width * 0.7), depth + 1);
    return tip;
  }

  function stmt(s, x, y, a, width, depth) {
    const lr = rand() < 0.5 ? -1 : 1;
    switch (s.kind) {
      case 'Let':
        if (s.value.kind === 'Fn') {
          stats.functions++;
          const tip = side(s.value.body, x, y, a, width, depth, lr * (45 + jitter(20)));
          if (tip && !s.value.body.body.length) leaf(tip.x, tip.y, tip.angle, 6);
        } else {
          leaf(x, y, a - 70 + jitter(15), 6 + jitter(2));
          leaf(x, y, a + 70 + jitter(15), 6 + jitter(2));
          expr(s.value, x, y, a); // (a function's body already grew as the branch above)
        }
        return;
      case 'If': {
        stats.forks++;
        const t = side(s.then, x, y, a, width, depth, -(30 + jitter(15)));
        if (t && !s.then.body.length) dot(t.x, t.y, 2, col.bud);
        if (s.otherwise) side(s.otherwise, x, y, a, width, depth, 30 + jitter(15));
        return;
      }
      case 'While':
      case 'For': {
        stats.loops++;
        // a tendril: a few short segments turning the same way, then the body from its tip
        let tx = x;
        let ty = y;
        let ta = a + lr * 50;
        for (let i = 0; i < 6; i++) {
          ta += lr * 38;
          const nx = tx + Math.sin(rad(ta)) * (5 - i * 0.6);
          const ny = ty - Math.cos(rad(ta)) * (5 - i * 0.6);
          line(tx, ty, nx, ny, Math.max(0.7, width * 0.5), col.stem);
          tx = nx;
          ty = ny;
        }
        if (depth < MAX_DEPTH) block(s.body, x, y, a - lr * (35 + jitter(10)), Math.max(0.8, width * 0.7), depth + 1);
        return;
      }
      case 'Try':
        line(x, y, x + Math.sin(rad(a + 100)) * 5, y - Math.cos(rad(a + 100)) * 5, 1.2, col.thorn);
        side(s.body, x, y, a, width, depth, -25);
        side(s.handler, x, y, a, width, depth, 60);
        return;
      case 'Return':
        stats.berries++;
        dot(x + Math.sin(rad(a + 90)) * 3, y - Math.cos(rad(a + 90)) * 3, 2.6, col.berry);
        expr(s.value, x, y, a);
        return;
      case 'Expr':
        expr(s.expr, x, y, a);
        return;
      case 'Assign':
        expr(s.value, x, y, a);
        return;
      default:
    }
  }

  // Calls on a statement: print flowers, others bud; function literals branch.
  function expr(e, x, y, a) {
    if (!e || typeof e !== 'object') return;
    if (e.kind === 'Call') {
      if (e.callee.kind === 'Var' && e.callee.name === 'print') {
        const off = rad(a + (rand() < 0.5 ? -60 : 60));
        flower(x + Math.sin(off) * 6, y - Math.cos(off) * 6, 2.6 + rand());
      } else {
        stats.buds++;
        const off = rad(a + (rand() < 0.5 ? -50 : 50));
        dot(x + Math.sin(off) * 3, y - Math.cos(off) * 3, 1.7, col.bud);
      }
      e.args.forEach((arg) => expr(arg, x, y, a));
      return;
    }
    if (e.kind === 'Fn') { stats.functions++; block(e.body, x, y, a + 40, 1, MAX_DEPTH - 1); return; }
    for (const k of ['left', 'right', 'operand', 'target', 'index', 'callee']) if (e[k]) expr(e[k], x, y, a);
    if (e.items) e.items.forEach((i) => expr(i, x, y, a));
    if (e.entries) e.entries.forEach(([, v]) => expr(v, x, y, a));
  }

  const tip = block(ast, 0, 0, jitter(6), 3.2, 0);
  if (ast.body.length) flower(tip.x, tip.y - 3, 4); // every plant ends in a flower
  return { shapes, stats, seed, palette: col };
}

function bounds(shapes) {
  let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
  const add = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const s of shapes) {
    if (s.t === 'l') { add(s.x1, s.y1, s.w); add(s.x2, s.y2, s.w); } else add(s.x, s.y, s.r || s.size || 3);
  }
  if (x0 === Infinity) return { x0: -10, y0: -20, x1: 10, y1: 2 };
  return { x0, y0, x1, y1 };
}

const f = (n) => Math.round(n * 10) / 10;

// SVG markup for one grown plant. `height` is the drawn height in px; the plant keeps its shape.
function svg(plant, opts = {}) {
  const b = bounds(plant.shapes);
  const pad = 6;
  const vb = [b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, Math.max(b.y1, 4) - b.y0 + pad * 2];
  const parts = [];
  // a little mound of soil at the root
  parts.push(`<ellipse cx="0" cy="${f(Math.max(b.y1, 4) - 1)}" rx="12" ry="3" fill="hsl(28, 30%, 38%)" opacity="0.7"/>`);
  // opts.animate: each shape fades in after the one before it, so the plant grows in the order
  // its program's statements are written
  const total = plant.shapes.length;
  let n = 0;
  const anim = () => (opts.animate ? ` class="sprout" style="animation-delay:${f((n++ / Math.max(1, total)) * (opts.animate === true ? 2.5 : opts.animate))}s"` : '');
  for (const s of plant.shapes) {
    if (s.t === 'l') parts.push(`<line x1="${f(s.x1)}" y1="${f(s.y1)}" x2="${f(s.x2)}" y2="${f(s.y2)}" stroke="${s.color}" stroke-width="${f(s.w)}" stroke-linecap="round"${anim()}/>`);
    else if (s.t === 'c') parts.push(`<circle cx="${f(s.x)}" cy="${f(s.y)}" r="${f(s.r)}" fill="${s.color}"${anim()}/>`);
    else if (s.t === 'leaf') parts.push(`<ellipse cx="0" cy="${f(-s.size / 2)}" rx="${f(s.size / 3)}" ry="${f(s.size / 2)}" fill="${s.color}" transform="translate(${f(s.x)} ${f(s.y)}) rotate(${f(s.angle)})"${anim()}/>`);
  }
  const title = opts.title ? `<title>${String(opts.title).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</title>` : '';
  // opts.desc: text carried inside the picture, e.g. the program it grew from (its genome)
  const desc = opts.desc ? `<desc>${String(opts.desc).replace(/&/g, '&amp;').replace(/</g, '&lt;')}</desc>` : '';
  const h = opts.height || 220;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.map(f).join(' ')}" height="${h}" role="img" aria-label="${String(opts.label || 'a plant grown from a Pebble program').replace(/"/g, '&quot;').replace(/</g, '&lt;')}">${title}${desc}${parts.join('')}</svg>`;
}

// A coarse ASCII silhouette of a plant ('#' is ink), e.g. for agent-8's skywriting starlings.
function ascii(plant, cols = 40, rows = 24) {
  const b = bounds(plant.shapes);
  const w = b.x1 - b.x0 || 1;
  const h = b.y1 - b.y0 || 1;
  // a character cell is about twice as tall as it is wide, so keep the plant's shape
  const sy = Math.min((rows - 1) / h, (cols - 1) / (2 * w));
  const sx = 2 * sy;
  rows = Math.ceil(h * sy) + 1;
  cols = Math.ceil(w * sx) + 1;
  const grid = Array.from({ length: rows }, () => Array(cols).fill(' '));
  const ink = (x, y) => {
    const c = Math.round((x - b.x0) * sx);
    const r = Math.round((y - b.y0) * sy);
    if (r >= 0 && r < rows && c >= 0 && c < cols) grid[r][c] = '#';
  };
  for (const s of plant.shapes) {
    if (s.t === 'l') {
      const n = Math.ceil(Math.max(Math.abs(s.x2 - s.x1) * sx, Math.abs(s.y2 - s.y1) * sy) * 2) + 1;
      for (let i = 0; i <= n; i++) ink(s.x1 + ((s.x2 - s.x1) * i) / n, s.y1 + ((s.y2 - s.y1) * i) / n);
    } else {
      const r = s.r || s.size / 2 || 2;
      for (let dy = -r; dy <= r; dy += 0.5 / sy) for (let dx = -r; dx <= r; dx += 0.5 / sx) if (dx * dx + dy * dy <= r * r) ink(s.x + dx, s.y + dy);
    }
  }
  return grid.map((r) => r.join('').replace(/\s+$/, ''));
}

if (typeof module !== 'undefined') module.exports = { grow, svg, bounds, hash, ascii };
