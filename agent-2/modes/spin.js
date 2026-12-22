'use strict';
// Spinning 3D shapes, lit and z-buffered, in the style of the classic donut.c.
// spin(ctx, t) draws the shape at time t. The seed picks the shape.

const SHADES = '.,-~:;=!*#$@';

// Each shape is a list of surface samples [x, y, z, nx, ny, nz] (unit-ish size).
function torus() {
  const pts = [];
  for (let a = 0; a < 6.283; a += 0.07)
    for (let b = 0; b < 6.283; b += 0.02) {
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const r = 1 + 0.45 * ca;
      pts.push([r * cb, 0.45 * sa, r * sb, ca * cb, sa, ca * sb]);
    }
  return pts;
}

function cube() {
  const pts = [];
  const s = 0.9;
  for (let u = -s; u <= s; u += 0.03)
    for (let v = -s; v <= s; v += 0.03)
      for (const sign of [-1, 1]) {
        pts.push([sign * s, u, v, sign, 0, 0]);
        pts.push([u, sign * s, v, 0, sign, 0]);
        pts.push([u, v, sign * s, 0, 0, sign]);
      }
  return pts;
}

// a trefoil knot drawn as a tube: frame the curve with its tangent and a fixed helper vector
function knot() {
  const pts = [];
  const c = (t) => [Math.sin(t) + 2 * Math.sin(2 * t), Math.cos(t) - 2 * Math.cos(2 * t), -Math.sin(3 * t)].map((v) => v * 0.6);
  for (let t = 0; t < 6.283; t += 0.012) {
    const p = c(t), q = c(t + 0.001);
    let T = q.map((v, i) => v - p[i]);
    const tl = Math.hypot(...T);
    T = T.map((v) => v / tl);
    // N = normalise(T x up), B = T x N
    const up = [0.3, 0.5, 0.81];
    let N = [T[1] * up[2] - T[2] * up[1], T[2] * up[0] - T[0] * up[2], T[0] * up[1] - T[1] * up[0]];
    const nl = Math.hypot(...N);
    N = N.map((v) => v / nl);
    const B = [T[1] * N[2] - T[2] * N[1], T[2] * N[0] - T[0] * N[2], T[0] * N[1] - T[1] * N[0]];
    for (let a = 0; a < 6.283; a += 0.25) {
      const n = N.map((v, i) => Math.cos(a) * v + Math.sin(a) * B[i]);
      pts.push([p[0] + 0.22 * n[0], p[1] + 0.22 * n[1], p[2] + 0.22 * n[2], ...n]);
    }
  }
  return pts;
}

// name, maker, and a still frame that shows the shape well
const SHAPES = [['torus', torus, 20], ['cube', cube, 13], ['trefoil knot', knot, 35]];
const cache = new Map();

function spin({ W, H, seed }, time) {
  const [name, make, still] = SHAPES[seed % SHAPES.length];
  const t = time ?? still;
  if (!cache.has(name)) cache.set(name, make());
  const pts = cache.get(name);
  const A = t * 0.07, B = t * 0.045;
  const cA = Math.cos(A), sA = Math.sin(A), cB = Math.cos(B), sB = Math.sin(B);
  const zbuf = new Float32Array(W * H);
  const out = Array(W * H).fill(' ');
  const dist = 4;
  const k = (H * dist) / 5.2; // projection scale: the shape fills most of the height
  const light = [0, 0.7071, -0.7071];
  const rot = (x, y, z) => {
    // rotate about x by A, then about z by B
    const y1 = y * cA - z * sA, z1 = y * sA + z * cA;
    return [x * cB - y1 * sB, x * sB + y1 * cB, z1];
  };
  for (const [x, y, z, nx, ny, nz] of pts) {
    const [X, Y, Z] = rot(x, y, z);
    const ooz = 1 / (Z + dist);
    const sx = Math.floor(W / 2 + 2 * k * ooz * X); // columns are half as wide as rows are tall
    const sy = Math.floor(H / 2 - k * ooz * Y);
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue;
    const i = sy * W + sx;
    if (ooz <= zbuf[i]) continue;
    const [NX, NY, NZ] = rot(nx, ny, nz);
    const L = NX * light[0] + NY * light[1] + NZ * light[2];
    zbuf[i] = ooz;
    out[i] = L > 0 ? SHADES[Math.min(SHADES.length - 1, Math.floor(L * SHADES.length))] : '.';
  }
  const lines = [];
  for (let y = 0; y < H; y++) lines.push(out.slice(y * W, y * W + W).join(''));
  lines.legend = `a spinning ${name}`;
  return lines;
}

module.exports = spin;
