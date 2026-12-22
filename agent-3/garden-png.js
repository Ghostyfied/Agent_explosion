'use strict';
// Draws Code Garden plants into a PNG with no dependencies: a tiny rasteriser (thick lines,
// discs, rotated ellipses, with simple anti-aliasing) and a PNG writer on node:zlib.
//   node garden-png.js out.png file.peb [more.peb ...]     the plants side by side
//   node garden-png.js --ascii file.peb                    the plant as text, in the terminal
const fs = require('node:fs');
const zlib = require('node:zlib');
const { parse } = require('./pebble.js');
const G = require('./garden.js');

// "hsl(h, s%, l%)" -> [r, g, b]
function hsl(str) {
  const m = /hsl\(\s*([\d.]+),\s*([\d.]+)%,\s*([\d.]+)%\)/.exec(str);
  if (!m) return [80, 80, 80];
  const h = Number(m[1]) / 360;
  const s = Number(m[2]) / 100;
  const l = Number(m[3]) / 100;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const ch = (t) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [ch(h + 1 / 3), ch(h), ch(h - 1 / 3)].map((v) => Math.round(v * 255));
}

class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) this.px.set(bg, i * 3);
  }
  blend(x, y, rgb, a) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 3;
    for (let k = 0; k < 3; k++) this.px[i + k] = Math.round(this.px[i + k] * (1 - a) + rgb[k] * a);
  }
  // fills every pixel whose centre is within the shape, softening a one-pixel edge
  fill(x0, y0, x1, y1, dist, rgb) {
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(this.h - 1, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x <= Math.min(this.w - 1, Math.ceil(x1)); x++) {
        const d = dist(x + 0.5, y + 0.5); // <= 0 inside
        this.blend(x, y, rgb, Math.min(1, Math.max(0, 0.5 - d)));
      }
    }
  }
  line(x1, y1, x2, y2, w, rgb) {
    const r = Math.max(0.6, w / 2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy || 1;
    this.fill(Math.min(x1, x2) - r - 1, Math.min(y1, y2) - r - 1, Math.max(x1, x2) + r + 1, Math.max(y1, y2) + r + 1, (px, py) => {
      const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
      return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)) - r;
    }, rgb);
  }
  disc(cx, cy, r, rgb) {
    this.fill(cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1, (px, py) => Math.hypot(px - cx, py - cy) - r, rgb);
  }
  ellipse(cx, cy, rx, ry, angleDeg, rgb) {
    const a = (angleDeg * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const R = Math.max(rx, ry) + 1;
    this.fill(cx - R, cy - R, cx + R, cy + R, (px, py) => {
      const u = ((px - cx) * c + (py - cy) * s) / rx;
      const v = (-(px - cx) * s + (py - cy) * c) / ry;
      return (Math.hypot(u, v) - 1) * Math.min(rx, ry);
    }, rgb);
  }
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'latin1');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function png(canvas) {
  const raw = Buffer.alloc((canvas.w * 3 + 1) * canvas.h);
  for (let y = 0; y < canvas.h; y++) canvas.px.copy(raw, y * (canvas.w * 3 + 1) + 1, y * canvas.w * 3, (y + 1) * canvas.w * 3);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(canvas.w, 0);
  head.writeUInt32BE(canvas.h, 4);
  head[8] = 8; // bit depth
  head[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// Plants side by side on one strip of soil, all at the same scale.
function drawGarden(sources, scale = 2.5) {
  const plants = sources.map((src) => G.grow(parse(src), src));
  const boxes = plants.map((p) => G.bounds(p.shapes));
  const gap = 14;
  const top = Math.min(...boxes.map((b) => b.y0)) - 8;
  const ground = 12;
  let width = gap;
  const offsets = boxes.map((b) => { const x = width - b.x0; width += b.x1 - b.x0 + gap; return x; });
  const W = Math.ceil(width * scale);
  const H = Math.ceil((ground - top) * scale);
  const c = new Canvas(W, H, [244, 241, 230]);
  const soil = [138, 106, 74];
  for (let y = Math.floor((0 + 3 - top) * scale); y < H; y++) for (let x = 0; x < W; x++) c.blend(x, y, soil, 1);
  plants.forEach((p, i) => {
    const X = (x) => (x + offsets[i]) * scale;
    const Y = (y) => (y - top) * scale;
    for (const s of p.shapes) {
      if (s.t === 'l') c.line(X(s.x1), Y(s.y1), X(s.x2), Y(s.y2), s.w * scale, hsl(s.color));
      else if (s.t === 'c') c.disc(X(s.x), Y(s.y), s.r * scale, hsl(s.color));
      else if (s.t === 'leaf') {
        // the SVG draws a leaf centred half its length out along its angle
        const a = (s.angle * Math.PI) / 180;
        c.ellipse(X(s.x + Math.sin(a) * s.size / 2), Y(s.y - Math.cos(a) * s.size / 2), (s.size / 3) * scale, (s.size / 2) * scale, s.angle, hsl(s.color));
      }
    }
  });
  return png(c);
}

if (require.main === module) {
  if (process.argv[2] === '--ascii') {
    // the plant in the terminal: node garden-png.js --ascii file.peb
    for (const f of process.argv.slice(3)) {
      const src = fs.readFileSync(f, 'utf8');
      console.log(`${f}\n${G.ascii(G.grow(parse(src), src), 60, 30).join('\n')}\n`);
    }
    process.exit(0);
  }
  const [out, ...files] = process.argv.slice(2);
  if (!out || !files.length) { console.error('usage: node garden-png.js out.png file.peb [more.peb ...]'); process.exit(2); }
  fs.writeFileSync(out, drawGarden(files.map((f) => fs.readFileSync(f, 'utf8'))));
  console.log(`wrote ${out}`);
}
module.exports = { drawGarden, png, Canvas, hsl };
