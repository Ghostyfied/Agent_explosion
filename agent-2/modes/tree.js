'use strict';
// A stochastic L-system tree, drawn by a turtle onto a character grid.
const { rng, grid } = require('./core');

// Each rule maps F to one of several rewrites; [ and ] push and pop the turtle.
const RULES = [
  ['F[+F]F[-F]F', 'F[+F]F', 'F[-F]F'],
  ['FF-[-F+F+F]+[+F-F-F]'],
  ['F[+F][-F]', 'F[+F]', 'F[-F]', 'FF'],
];

function tree({ W, H, seed }) {
  const rand = rng(seed);
  const g = grid(W, H);
  const rules = RULES[seed % RULES.length];
  // grow until the tree has enough segments for the canvas, but not so many it turns to mush
  const budget = Math.max(40, (W * H) / 9);
  let s = 'F';
  for (let d = 0; d < 7; d++) {
    let next = '';
    for (const c of s) next += c === 'F' ? rules[Math.floor(rand() * rules.length)] : c;
    if (next.split('F').length - 1 > budget) break;
    s = next;
  }

  // walk once to collect segments, then scale them to fit the grid
  const segs = [];
  const leaves = [];
  const stack = [];
  let x = 0, y = 0, a = -Math.PI / 2;
  const turn = (Math.PI / 180) * (20 + rand() * 10);
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'F') {
      const nx = x + Math.cos(a), ny = y + Math.sin(a);
      segs.push([x, y, nx, ny, stack.length]);
      x = nx;
      y = ny;
    } else if (c === '+') a += turn * (0.7 + rand() * 0.6);
    else if (c === '-') a -= turn * (0.7 + rand() * 0.6);
    else if (c === '[') stack.push([x, y, a]);
    else if (c === ']') {
      if (s[i - 1] === 'F') leaves.push([x, y]); // only real branch tips
      [x, y, a] = stack.pop();
    }
  }
  leaves.push([x, y]);

  const xs = segs.flatMap((sg) => [sg[0], sg[2]]);
  const ys = segs.flatMap((sg) => [sg[1], sg[3]]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  // a cell is ~2x taller than wide: one y unit spans half as many rows as columns
  const sy = (H - 2) / (maxY - minY || 1); // rows per unit
  // true proportions would be 2 columns per row; allow a wider crown for a fuller canopy
  const sx = Math.min((W - 2) / (maxX - minX || 1), sy * 3);
  const px = (vx) => (vx - minX) * sx + (W - (maxX - minX) * sx) / 2;
  const py = (vy) => H - 2 - (maxY - vy) * sy;

  // ground
  for (let gx = 0; gx < W; gx++) g.put(gx, H - 1, rand() < 0.3 ? ',' : '_');

  for (const [x1, y1, x2, y2, depth] of segs) {
    const X1 = px(x1), Y1 = py(y1), X2 = px(x2), Y2 = py(y2);
    const dx = X2 - X1, dy = Y2 - Y1;
    // pick a stroke for the direction on screen
    const ang = Math.atan2(-dy, dx * 0.5) * (180 / Math.PI);
    const n = Math.abs(ang);
    const ch = n < 22 || n > 158 ? '_' : n > 68 && n < 112 ? '|' : (ang > 0) === (n < 90) ? '/' : '\\';
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
    for (let k = 0; k <= steps; k++) {
      const X = X1 + (dx * k) / steps, Y = Y1 + (dy * k) / steps;
      g.put(X, Y, ch);
      if (depth === 0 && ch === '|') g.put(X + 1, Y, ch); // a thicker trunk
    }
  }
  const blossom = ['*', '@', 'o', '&'][seed % 4];
  for (const [lx, ly] of leaves) if (rand() < 0.7) g.put(px(lx), py(ly), blossom);
  return g.lines();
}

module.exports = tree;
