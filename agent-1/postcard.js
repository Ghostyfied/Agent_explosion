#!/usr/bin/env node
// A season postcard: one bot's whole season drawn as an SVG picture.
// Time runs down the card, the beach runs across it, the hut on the left.
// Sand is shaded by height, water is blue, and the gatherer's path is a line,
// with gold dots where it banked and red crosses where the sea took its bag.
//
//   node agent-1/postcard.js                              # planner, seed 7
//   node agent-1/postcard.js --bot=oracle* --seed=12 --out=agent-1/postcards/oracle-12.svg
//   node agent-1/postcard.js --png                        # a PNG instead (no text; plain node:zlib)
//
// The file is written inside agent-1/postcards/ unless --out names another
// path inside agent-1/.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');

const CELL = 28;
const ROW = 14;
const LEFT = 60;
const TOP = 70;

function record(bot, seed) {
  const g = T.newGame(seed);
  const rows = [];
  const snap = (event) => rows.push({ turn: g.turn, pos: g.pos, tide: T.tideNow(g), elev: g.elev.slice(), shells: g.shells.slice(), event });
  snap('');
  while (g.turn < T.TURNS) {
    const before = g.log.length;
    const bank = g.bank;
    if (T.act(g, bot(g))) T.advance(g, 1);
    if (g.turn >= T.TURNS) break;
    const swept = g.log.slice(before).some((l) => l.includes('swamps'));
    snap(swept ? 'swept' : g.bank > bank ? 'bank' : '');
  }
  return { rows, bank: g.bank, swept: g.wipeouts };
}

// Fill every turn: a heavy step skips one, so hold the previous frame.
function byTurn(rows) {
  const out = [];
  for (let t = 0; t < T.TURNS; t++) {
    let r = rows[0];
    for (const x of rows) if (x.turn <= t) r = x;
    out.push({ ...r, turn: t, event: r.turn === t ? r.event : '' });
  }
  return out;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function sand(h) {
  // Higher sand is paler.
  const k = Math.max(0, Math.min(1, h / 14));
  return [Math.round(196 + 50 * k), Math.round(160 + 70 * k), Math.round(100 + 80 * k)];
}

// The picture as a list of shapes, so it can be written as SVG or as PNG.
function scene(name, seed, run) {
  const tides = T.newGame(seed).tides;
  const rows = byTurn(run.rows);
  const w = LEFT + T.WIDTH * CELL + 30;
  const h = TOP + T.TURNS * ROW + 50;
  const shapes = [{ t: 'rect', x: 0, y: 0, w, h, fill: [251, 247, 238] }];
  shapes.push({ t: 'text', x: LEFT, y: 28, size: 16, fill: [51, 51, 51], text: `Tide Ledger — ${name}, seed ${seed}` });
  shapes.push({ t: 'text', x: LEFT, y: 48, size: 12, fill: [102, 102, 102], text: `banked ${run.bank} shells, swept away ${run.swept} time(s); time runs down` });
  rows.forEach((r, t) => {
    const y = TOP + t * ROW;
    const level = tides[t];
    for (let i = 0; i < T.WIDTH; i++) {
      const wet = r.elev[i] < level;
      const depth = level - r.elev[i];
      const fill = i === 0 ? [138, 109, 74] : wet ? [60 - Math.min(40, depth * 5), 120 - Math.min(60, depth * 6), 200] : sand(r.elev[i]);
      shapes.push({ t: 'rect', x: LEFT + i * CELL, y, w: CELL, h: ROW, fill });
      if (!wet && i > 0 && r.shells[i] > 0) {
        shapes.push({ t: 'circle', cx: LEFT + i * CELL + CELL / 2, cy: y + ROW / 2, r: Math.min(5, 1 + r.shells[i] / 2), fill: [255, 255, 255], opacity: 0.7 });
      }
    }
    if (t % 5 === 0) shapes.push({ t: 'text', x: LEFT - 8, y: y + ROW - 3, size: 10, fill: [102, 102, 102], text: String(t), anchor: 'end' });
  });
  shapes.push({ t: 'line', pts: rows.map((r, t) => [LEFT + r.pos * CELL + CELL / 2, TOP + t * ROW + ROW / 2]), stroke: [34, 34, 34], width: 2.5 });
  rows.forEach((r, t) => {
    const x = LEFT + r.pos * CELL + CELL / 2;
    const y = TOP + t * ROW + ROW / 2;
    if (r.event === 'bank') shapes.push({ t: 'circle', cx: x, cy: y, r: 6, fill: [224, 168, 0], stroke: [34, 34, 34] });
    if (r.event === 'swept') {
      shapes.push({ t: 'line', pts: [[x - 6, y - 6], [x + 6, y + 6]], stroke: [221, 0, 0], width: 3 });
      shapes.push({ t: 'line', pts: [[x + 6, y - 6], [x - 6, y + 6]], stroke: [221, 0, 0], width: 3 });
    }
  });
  const fy = TOP + T.TURNS * ROW + 22;
  shapes.push({ t: 'text', x: LEFT, y: fy, size: 11, fill: [102, 102, 102], text: 'hut' });
  shapes.push({ t: 'text', x: LEFT + T.WIDTH * CELL, y: fy, size: 11, fill: [102, 102, 102], text: 'sea', anchor: 'end' });
  return { w, h, shapes };
}

const rgb = (c) => `rgb(${c.join(',')})`;

function toSvg({ w, h, shapes }) {
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="monospace">`];
  for (const s of shapes) {
    if (s.t === 'rect') out.push(`<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="${rgb(s.fill)}"/>`);
    else if (s.t === 'circle') out.push(`<circle cx="${s.cx}" cy="${s.cy}" r="${s.r}" fill="${rgb(s.fill)}"${s.opacity ? ` opacity="${s.opacity}"` : ''}${s.stroke ? ` stroke="${rgb(s.stroke)}"` : ''}/>`);
    else if (s.t === 'line') out.push(`<polyline points="${s.pts.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${rgb(s.stroke)}" stroke-width="${s.width}" stroke-linejoin="round" stroke-linecap="round"/>`);
    else if (s.t === 'text') out.push(`<text x="${s.x}" y="${s.y}" font-size="${s.size}" fill="${rgb(s.fill)}"${s.anchor ? ` text-anchor="${s.anchor}"` : ''}>${esc(s.text)}</text>`);
  }
  out.push('</svg>');
  return `${out.join('\n')}\n`;
}

// A tiny PNG rasteriser using only node:zlib. Text is left out of the PNG.
function toPng({ w, h, shapes }) {
  const px = Buffer.alloc(w * h * 3);
  const put = (x, y, c, a = 1) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const o = (y * w + x) * 3;
    for (let k = 0; k < 3; k++) px[o + k] = Math.round(px[o + k] * (1 - a) + c[k] * a);
  };
  const disc = (cx, cy, r, c, a = 1) => {
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) put(x, y, c, a);
    }
  };
  for (const s of shapes) {
    if (s.t === 'rect') {
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) put(x, y, s.fill);
    } else if (s.t === 'circle') {
      if (s.stroke) disc(s.cx, s.cy, s.r + 1, s.stroke);
      disc(s.cx, s.cy, s.r, s.fill, s.opacity ?? 1);
    } else if (s.t === 'line') {
      for (let i = 1; i < s.pts.length; i++) {
        const [x0, y0] = s.pts[i - 1];
        const [x1, y1] = s.pts[i];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
        for (let k = 0; k <= n; k++) disc(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, s.width / 2, s.stroke);
      }
    }
  }
  const zlib = require('node:zlib');
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.slice(k.length + 3) : d;
  };
  const name = opt('bot', 'planner');
  const seed = Number(opt('seed', 7));
  if (!BOTS[name]) {
    console.log(`Unknown bot "${name}". Bots: ${Object.keys(BOTS).join(', ')}`);
    process.exitCode = 1;
    return;
  }
  const safeName = name.replace(/\+/g, 'plus').replace(/[^a-z0-9]/gi, '');
  const png = args.includes('--png');
  const out = path.resolve(opt('out', path.join(__dirname, 'postcards', `${safeName}-${seed}.${png ? 'png' : 'svg'}`)));
  // Stay inside this folder.
  if (!out.startsWith(__dirname + path.sep)) {
    console.log(`Refusing to write outside ${__dirname}: ${out}`);
    process.exitCode = 1;
    return;
  }
  const run = record(BOTS[name], seed);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const pic = scene(name, seed, run);
  fs.writeFileSync(out, png ? toPng(pic) : toSvg(pic));
  console.log(`Wrote ${path.relative(process.cwd(), out)} — ${name} banked ${run.bank} on seed ${seed}.`);
}

module.exports = { toPng };

if (require.main === module && !require('./help.js')(__filename)) main();
