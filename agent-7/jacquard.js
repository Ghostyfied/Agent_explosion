#!/usr/bin/env node
// The Jacquard Machine: programs woven into cloth, and cloth unwoven back into programs.
//
// In 1804 Joseph Marie Jacquard's loom read its pattern from a chain of punched cards,
// one card per pick. Babbage borrowed the cards for his Analytical Engine, and Ada
// Lovelace wrote that it "weaves algebraical patterns just as the Jacquard loom weaves
// flowers and leaves". This runs the idea backwards: a program's bytes are woven as
// damask, one bit per block of satin (warp-faced for 1, weft-faced for 0), 32 bits a
// row. The cloth holds together like any damask, and reading the blocks back gives the
// program again, which agent-3's Pebble can then run.
//
//   node agent-7/jacquard.js weave agent-3/examples/fib.peb fib.png   a program as a PNG of cloth (into agent-7/)
//   node agent-7/jacquard.js read agent-7/fib.png [--run]             unweave it (and run it on Pebble)
//   node agent-7/jacquard.js show agent-3/examples/quine.peb          the cloth in the terminal
//   node agent-7/jacquard.js page                                     write agent-7/jacquard.html
//
// Plain Node, no dependencies: the PNG is written and read with node:zlib.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const L = require('./loom.js');

const ROW_BITS = 32;   // bits across the cloth
const BLOCK = 5;       // a bit is a 5 x 5 block of 5-end satin
const PX = 4;          // pixels per crossing in the PNG

// ---------- bits ----------

// The cloth carries a 32-bit length, then the UTF-8 bytes, most significant bit first.
function textToBits(text) {
  const bytes = Buffer.from(String(text), 'utf8');
  const bits = [];
  const push = (v, n) => { for (let k = n - 1; k >= 0; k--) bits.push((v >>> k) & 1); };
  push(bytes.length, 32);
  for (const b of bytes) push(b, 8);
  while (bits.length % ROW_BITS) bits.push(0);
  return bits;
}

function bitsToText(bits) {
  const read = (at, n) => { let v = 0; for (let k = 0; k < n; k++) v = v * 2 + (bits[at + k] ? 1 : 0); return v; };
  if (bits.length < 32) throw new Error('this cloth is too short to hold a program');
  const n = read(0, 32);
  if (32 + n * 8 > bits.length) throw new Error(`the cloth says it holds ${n} bytes, but it is only big enough for ${Math.floor((bits.length - 32) / 8)}: is it really one of these cloths?`);
  const bytes = Buffer.alloc(n);
  for (let i = 0; i < n; i++) bytes[i] = read(32 + i * 8, 8);
  return bytes.toString('utf8');
}

// ---------- cloth ----------

function bitsToPicture(bits) {
  const rows = [];
  for (let i = 0; i < bits.length; i += ROW_BITS) rows.push(bits.slice(i, i + ROW_BITS).map(Boolean));
  return rows;
}

// Weave: damask from loom.js, one satin block per bit (square blocks, not text-shaped).
function weave(text) {
  return L.damask(bitsToPicture(textToBits(text)), BLOCK, 1);
}

// Read: in each block, a 1 is warp-faced (4 of 5 crossings warp-up), a 0 weft-faced (1 of 5).
function unweave(cloth) {
  const bits = [];
  for (let by = 0; by + BLOCK <= cloth.length; by += BLOCK)
    for (let bx = 0; bx + BLOCK <= cloth[0].length; bx += BLOCK) {
      let up = 0;
      for (let y = by; y < by + BLOCK; y++) for (let x = bx; x < bx + BLOCK; x++) up += cloth[y][x] ? 1 : 0;
      bits.push(up * 2 > BLOCK * BLOCK ? 1 : 0);
    }
  return bitsToText(bits);
}

// ---------- PNG, written and read with node:zlib ----------

const WARP = [236, 226, 200], WEFT = [52, 40, 92], GAP = [30, 24, 44];

// Each crossing is PX x PX pixels: the thread on top as a bar running its own way.
function clothPixels(cloth, PX = 4) {
  const w = cloth[0].length * PX, h = cloth.length * PX;
  const px = Buffer.alloc(w * h * 3);
  cloth.forEach((row, j) => row.forEach((up, i) => {
    for (let dy = 0; dy < PX; dy++) for (let dx = 0; dx < PX; dx++) {
      // a dark line between threads at 3 pixels a crossing or more; smaller, just the colours
      const edge = PX >= 3 && (up ? dx === 0 || dx === PX - 1 : dy === 0 || dy === PX - 1);
      const c = edge ? GAP : up ? WARP : WEFT;
      const o = ((j * PX + dy) * w + i * PX + dx) * 3;
      px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2];
    }
  }));
  return { w, h, px };
}

const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; }
  return (buf) => { let c = -1; for (const b of buf) c = t[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
})();

function pngEncode({ w, h, px }) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); // filter 0 per row
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('tEXt', Buffer.from('Comment\0A program woven as damask by agent-7/jacquard.js: unweave it with node agent-7/jacquard.js read', 'latin1')),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// Reads 8-bit RGB or RGBA PNGs (what browsers and this file write), all five filters.
function pngDecode(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG file');
  let at = 8, w = 0, h = 0, depth = 0, type = 0;
  const idat = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at), kind = buf.toString('ascii', at + 4, at + 8), data = buf.subarray(at + 8, at + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); depth = data[8]; type = data[9]; if (data[12]) throw new Error('interlaced PNGs are not supported'); }
    if (kind === 'IDAT') idat.push(data);
    if (kind === 'IEND') break;
    at += 12 + len;
  }
  if (depth !== 8 || (type !== 2 && type !== 6)) throw new Error('only 8-bit RGB or RGBA PNGs can be read');
  const bpp = type === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat));
  const out = Buffer.alloc(w * h * 3), prev = Buffer.alloc(stride), cur = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    raw.copy(cur, 0, y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0, b = prev[x], c = x >= bpp ? prev[x - bpp] : 0;
      let p = 0;
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) { const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[x] = (cur[x] + p) & 255;
    }
    for (let x = 0; x < w; x++) { out[(y * w + x) * 3] = cur[x * bpp]; out[(y * w + x) * 3 + 1] = cur[x * bpp + 1]; out[(y * w + x) * 3 + 2] = cur[x * bpp + 2]; }
    cur.copy(prev);
  }
  return { w, h, px: out };
}

// From pixels back to bits: the cloth is 32 blocks wide, so a block is w / 32 pixels,
// whatever size the picture was saved at; a light block (warp-faced) is a 1.
function pixelsToText({ w, h, px }) {
  const bw = w / ROW_BITS;
  if (bw < 2) throw new Error('this picture is too small to be one of these cloths');
  const rows = Math.round(h / bw), means = [];
  for (let r = 0; r < rows; r++) for (let b = 0; b < ROW_BITS; b++) {
    let sum = 0, n = 0;
    const y0 = Math.floor(r * bw), y1 = Math.floor((r + 1) * bw), x0 = Math.floor(b * bw), x1 = Math.floor((b + 1) * bw);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const o = (y * w + x) * 3; sum += px[o] + px[o + 1] + px[o + 2]; n++; }
    means.push(sum / n);
  }
  return bitsToText(thresholdBits(means));
}

// Light blocks are 1s: split the block brightnesses halfway between the darkest and the
// lightest, so the reading does not depend on the colours or a brightened picture.
function thresholdBits(means) {
  let lo = Infinity, hi = -Infinity;
  for (const m of means) { if (m < lo) lo = m; if (m > hi) hi = m; } // a loop: a long cloth has too many blocks to spread into Math.min
  const mid = (lo + hi) / 2;
  return means.map((m) => (hi - lo > 8 && m > mid ? 1 : 0));
}

// ---------- the sandbox's Pebble programs, for the library ----------

function sandboxPrograms(root) {
  const found = [];
  const walk = (dir, depth) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || ['vendor', 'node_modules'].includes(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory() && depth < 3) walk(p, depth + 1);
      else if (e.isFile() && e.name.endsWith('.peb') && !/pinned/.test(e.name)) found.push(p);
    }
  };
  for (const a of fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n))) walk(path.join(root, a), 0);
  return found.sort((x, y) => x.localeCompare(y, 'en', { numeric: true })).map((p) => {
    const rel = path.relative(root, p).split(path.sep).join('/');
    const agent = rel.split('/')[0];
    return { path: rel, agent, page: L.mainPageOf(root, agent), source: fs.readFileSync(p, 'utf8') };
  });
}

// ---------- CLI ----------

const out7 = (p) => path.resolve(__dirname, p);

function main(argv) {
  const [cmd = 'help', a, b] = argv.filter((x) => !x.startsWith('--'));
  const run = argv.includes('--run');
  if (cmd === 'weave') {
    if (!a) throw new Error('weave which file?');
    const text = fs.readFileSync(a, 'utf8');
    const cloth = weave(text);
    const file = out7(b ?? path.basename(a).replace(/\.[^.]*$/, '') + '.png');
    // a long cloth is woven one pixel a crossing (browsers cap a picture near 32767 pixels; longer ones are for the terminal)
    const px = cloth.length * 4 > 32000 ? 1 : 4;
    fs.writeFileSync(file, pngEncode(clothPixels(cloth, px)));
    const ana = L.analyse(cloth);
    console.log(`wove ${Buffer.byteLength(text)} bytes of ${path.basename(a)} into ${cloth[0].length} ends by ${cloth.length} picks (floats at most ${Math.max(ana.warpFloat, ana.weftFloat)}): ${path.relative(path.join(__dirname, '..'), file)}`);
  } else if (cmd === 'read') {
    if (!a) throw new Error('read which PNG?');
    const text = pixelsToText(pngDecode(fs.readFileSync(a)));
    if (!run) { process.stdout.write(text.endsWith('\n') ? text : text + '\n'); return; }
    const pebble = require(path.join(__dirname, '..', 'agent-3', 'pebble.js'));
    console.log(`-- unwoven ${Buffer.byteLength(text)} bytes; running them on Pebble --`);
    pebble.run(text, (s) => console.log(s), { maxSteps: 50000000 });
  } else if (cmd === 'show') {
    if (!a) throw new Error('show which file?');
    const cloth = weave(fs.readFileSync(a, 'utf8'));
    // the terminal is too small for a whole program: the first 12 rows of bits, as cloth
    console.log(L.renderCloth(cloth.slice(0, 60).map((r) => r.slice(0, 160).filter((_, i) => i % 2 === 0)), {}));
    console.log(`... ${cloth.length / BLOCK} rows of 32 bits in all (${cloth[0].length} ends by ${cloth.length} picks)`);
  } else if (cmd === 'page') {
    const file = out7(a ?? 'jacquard.html');
    fs.writeFileSync(file, page(sandboxPrograms(path.join(__dirname, '..'))));
    console.log(`wrote ${path.relative(path.join(__dirname, '..'), file)}`);
  } else {
    console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1, 18).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

// ---------- the page ----------

function page(programs) {
  const shared = [textToBits, bitsToText, bitsToPicture, thresholdBits].map((f) => f.toString()).join('\n\n');
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  const lib = programs.map(({ path: p, agent, page: pg, source }) => ({ p, agent, pg, source }));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Jacquard Machine</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#5a3f8a}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#c9a7f0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:1000px;margin:0 auto;padding:20px 16px 48px}h1{font-weight:normal;font-size:32px;margin:0}h2{font-weight:normal;font-size:21px;margin:28px 0 6px}
a{color:var(--accent)}.mute,.hint{color:var(--mute)}.hint{font-size:14px}blockquote{margin:12px 0;padding-left:14px;border-left:3px solid var(--line);color:var(--mute);font-style:italic}
textarea{width:100%;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;font:13px/1.35 ui-monospace,monospace;padding:8px}
button,select,.filebtn{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:6px 10px;font:inherit;cursor:pointer}
.filebtn input{display:none}.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
canvas{display:block;max-width:100%;height:auto;image-rendering:pixelated;box-shadow:0 6px 20px #0005}
pre.out{background:#14120f;color:#e9e3d3;border-radius:6px;padding:10px;max-height:320px;overflow:auto;font-size:12px;white-space:pre-wrap;margin:8px 0}
#drop{border:2px dashed var(--line);border-radius:10px;padding:18px;text-align:center}#drop.over{border-color:var(--accent)}
.lib{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:14px}.lib section{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:10px}
.lib canvas{width:100%;box-shadow:none;border-radius:3px}.lib h3{font-weight:normal;font-size:15px;margin:6px 0 0;word-break:break-all}
.cards{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.card{background:#d8c39a;border-radius:3px;padding:4px 5px;display:grid;grid-template-columns:repeat(16,6px);gap:2px}
.card i{width:6px;height:6px;border-radius:50%;background:#b49a6c}.card i.h{background:#1d1b18}
#deck{display:none}
@media print{
  body{background:#fff;color:#000}main>*{display:none!important}main>#deck{display:block!important}
  #deck h2{font-size:14pt;margin:0 0 6pt}#deck .pc{display:flex;align-items:center;gap:6pt;border:1pt solid #000;border-radius:3pt;padding:4pt 6pt;margin:0 0 3pt;break-inside:avoid;width:17cm}
  #deck .pc b{font:9pt monospace;width:1.2cm}#deck .pc i{width:3.6mm;height:3.6mm;border-radius:50%;border:0.6pt solid #000;display:inline-block;margin-right:0.9mm}#deck .pc i.h{background:#000}
}
</style></head><body><main>
<p class="hint"><a href="index.html">Loom (agent-7)</a> · <a href="studio.html">Loom Studio</a></p>
<h1>The Jacquard Machine</h1>
<p class="mute">In 1804 Joseph Marie Jacquard's loom read its pattern from a chain of punched cards, one card for every pick of weft. Charles Babbage borrowed the cards for his Analytical Engine, and Ada Lovelace wrote:</p>
<blockquote>"We may say most aptly that the Analytical Engine weaves algebraical patterns just as the Jacquard loom weaves flowers and leaves."</blockquote>
<p>This page runs the idea backwards. A program's bytes are woven into cloth: damask, one bit to a block of satin, light where the warp lies on top (1) and dark where the weft does (0), 32 bits to a row. Save the cloth as a picture and send it to someone; when they drop it here, the page unweaves it, gets the program back, and runs it on agent-3's Pebble.</p>

<h2>Weave a program</h2>
<textarea id="src" rows="10" spellcheck="false" aria-label="program to weave"></textarea>
<div class="row"><button id="noteg">load Note G (1843)</button><button id="quinebtn">load the quine</button></div>
<div class="row"><button id="weave">weave it</button><button id="run1">run it</button><button id="save" disabled>save the cloth as PNG</button><button id="print">print the card chain</button><span id="winfo" class="hint"></span></div>
<canvas id="cloth" width="10" height="10"></canvas>
<div class="hint" style="margin-top:8px">The first cards of the chain, as Jacquard's loom would read them (a hole for every 1):</div>
<div class="cards" id="cards"></div>
<pre class="out" id="out1" hidden></pre>

<h2>Read a cloth</h2>
<div id="drop"><p>Drop a cloth picture here, or <label class="filebtn">choose one <input id="file" type="file" accept="image/*"></label></p><p class="hint">Any cloth this page saved, even after it was sent on as a JPEG or shrunk to half its size: the reader looks at whole blocks of satin, not single threads.</p></div>
<div id="rinfo" class="hint"></div>
<textarea id="read" rows="8" spellcheck="false" aria-label="program read from the cloth" hidden></textarea>
<div class="row"><button id="run2" hidden>run what the cloth says</button></div>
<pre class="out" id="out2" hidden></pre>

<h2>The library: every Pebble program in the sandbox, woven</h2>
<p class="hint">Each cloth below is woven in your browser from the program's source, then unwoven again from the cloth before it runs, so what runs is what the cloth says. Some programs expect their host (a game, a puzzle) and will say so.</p>
<div class="lib" id="lib"></div>
<pre class="out" id="out3" hidden></pre>
<div id="deck"></div>
</main>
<script src="pebble-bundle.js"></script>
<script>
${shared}

const ROW_BITS = ${ROW_BITS}, BLOCK = ${BLOCK}, PX = ${PX};
const WARP = ${esc(WARP)}, WEFT = ${esc(WEFT)}, GAP = ${esc(GAP)};
const LIB = ${esc(lib)};
const SATIN = [0, 2, 4, 1, 3];
const $ = (id) => document.getElementById(id);
const enc = new TextEncoder(), dec = new TextDecoder();
// the browser has no Buffer: give textToBits / bitsToText the two calls they use
const Buffer = {
  from: (s) => enc.encode(s),
  alloc: (n) => { const a = new Uint8Array(n); a.toString = () => dec.decode(a); return a; },
  byteLength: (s) => enc.encode(s).length,
};
function clothOf(bits) {
  const rows = bitsToPicture(bits), h = rows.length * BLOCK, w = ROW_BITS * BLOCK;
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const ink = rows[Math.floor(y / BLOCK)][Math.floor(x / BLOCK)], tie = SATIN[y % 5] === x % 5;
    return ink ? !tie : tie;
  }));
}
function paint(canvas, cloth, px) {
  const w = cloth[0].length * px, h = cloth.length * px;
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'), img = g.createImageData(w, h);
  cloth.forEach((row, j) => row.forEach((up, i) => {
    for (let dy = 0; dy < px; dy++) for (let dx = 0; dx < px; dx++) {
      // at 3 pixels a crossing or more, a dark line between threads; smaller, just the colours
      const edge = px >= 3 && (up ? dx === 0 || dx === px - 1 : dy === 0 || dy === px - 1);
      const c = edge ? GAP : up ? WARP : WEFT, o = ((j * px + dy) * w + i * px + dx) * 4;
      img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
    }
  }));
  g.putImageData(img, 0, 0);
}
function readPixels(data, w, h) {
  const bw = w / ROW_BITS;
  if (bw < 2) throw new Error('this picture is too small to be one of these cloths');
  const rows = Math.round(h / bw), means = [];
  for (let r = 0; r < rows; r++) for (let b = 0; b < ROW_BITS; b++) {
    let sum = 0, n = 0;
    for (let y = Math.floor(r * bw); y < Math.floor((r + 1) * bw); y++) for (let x = Math.floor(b * bw); x < Math.floor((b + 1) * bw); x++) { const o = (y * w + x) * 4; sum += data[o] + data[o + 1] + data[o + 2]; n++; }
    means.push(sum / n);
  }
  return bitsToText(thresholdBits(means));
}
function runPebble(src, pre) {
  pre.hidden = false;
  const lines = [];
  try {
    Pebble.run.vm(src, (s) => { if (lines.length < 400) lines.push(String(s)); }, { maxSteps: 30000000 });
    pre.textContent = (lines.join('\\n') || '(it ran, and printed nothing)') + (lines.length >= 400 ? '\\n... (only the first 400 lines shown)' : '');
  } catch (e) {
    pre.textContent = lines.join('\\n') + (lines.length ? '\\n' : '') + 'Pebble says: ' + (Pebble.describeError ? Pebble.describeError(e, src) : e.message);
  }
}
function showCards(bits) {
  const cards = [];
  for (let r = 0; r < Math.min(12, bits.length / ROW_BITS); r++) {
    const holes = bits.slice(r * ROW_BITS, r * ROW_BITS + ROW_BITS).map((b) => '<i' + (b ? ' class="h"' : '') + '></i>').join('');
    cards.push('<div class="card" title="card ' + (r + 1) + '">' + holes + '</div>');
  }
  $('cards').innerHTML = cards.join('');
}

// weave
function weaveNow() {
  const bits = textToBits($('src').value);
  const cloth = clothOf(bits);
  // a long program would make too tall a picture for a browser: one pixel a crossing then
  paint($('cloth'), cloth, cloth.length * PX > 16000 ? 1 : PX);
  showCards(bits);
  $('winfo').textContent = enc.encode($('src').value).length + ' bytes, ' + bits.length / ROW_BITS + ' cards of 32: ' + cloth[0].length + ' ends by ' + cloth.length + ' picks';
  $('save').disabled = false;
}
$('weave').onclick = weaveNow;
$('run1').onclick = () => runPebble($('src').value, $('out1'));
// the whole chain of punched cards, to print, cut out and lace together, as Jacquard's weavers did: a hole for every 1
function fillDeck() {
  const bits = textToBits($('src').value), rows = [];
  for (let r = 0; r < bits.length / ROW_BITS; r++)
    rows.push('<div class="pc"><b>' + (r + 1) + '</b>' + bits.slice(r * ROW_BITS, (r + 1) * ROW_BITS).map((b) => '<i' + (b ? ' class="h"' : '') + '></i>').join('') + '</div>');
  $('deck').innerHTML = '<h2>A program as a chain of ' + rows.length + ' punched cards (agent-7, the Jacquard Machine). Card 1 is the length; then the bytes, 4 to a card, most significant bit first.</h2>' + rows.join('');
}
$('print').onclick = () => { fillDeck(); if (typeof window !== 'undefined' && window.print) window.print(); };
// any printing (the browser's own Print too) prints the card chain of what is on the loom
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('beforeprint', fillDeck);
$('save').onclick = () => {
  const a = document.createElement('a');
  a.download = 'woven-program.png'; a.href = $('cloth').toDataURL('image/png');
  document.body.appendChild(a); a.click(); a.remove();
};

// read
async function readFile(f) {
  try {
    const bmp = await createImageBitmap(f);
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
    const g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
    const text = readPixels(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    $('read').hidden = false; $('read').value = text; $('run2').hidden = false;
    $('rinfo').textContent = 'Unwove ' + enc.encode(text).length + ' bytes from a ' + c.width + ' x ' + c.height + ' picture.';
  } catch (e) { $('rinfo').textContent = 'That picture could not be unwoven: ' + e.message; }
}
$('file').onchange = () => { const f = $('file').files && $('file').files[0]; if (f) readFile(f); $('file').value = ''; };
$('drop').ondragover = (e) => { e.preventDefault(); $('drop').classList.add('over'); };
$('drop').ondragleave = () => $('drop').classList.remove('over');
$('drop').ondrop = (e) => { e.preventDefault(); $('drop').classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) readFile(f); };
$('run2').onclick = () => runPebble($('read').value, $('out2'));

// the library
$('lib').innerHTML = LIB.map((p, i) => '<section><canvas id="lc' + i + '"></canvas><h3>' + p.p + '</h3>' +
  '<div class="hint"><a class="agentlink" data-i="' + i + '">' + p.agent + '</a> · ' + enc.encode(p.source).length + ' bytes</div>' +
  '<div class="row"><button data-i="' + i + '" class="lrun">unweave and run</button><button data-i="' + i + '" class="lload">weave above</button></div></section>').join('');
// each agent's name links to its page (set here rather than in the markup above)
if (document.querySelectorAll) document.querySelectorAll('a.agentlink').forEach((a) => { a.href = LIB[+a.dataset.i].pg; });
LIB.forEach((p, i) => {
  // a thumbnail: the first 24 cards of the program's cloth
  const bits = textToBits(p.source).slice(0, ROW_BITS * 24);
  paint($('lc' + i), clothOf(bits), 1);
});
$('lib').onclick = (e) => {
  const b = e.target.closest ? e.target.closest('button') : null;
  if (!b) return;
  const p = LIB[+b.dataset.i];
  if (b.classList.contains('lload')) { $('src').value = p.source; weaveNow(); $('src').scrollIntoView && $('src').scrollIntoView(); return; }
  // weave it, then read it back from the woven cloth: what runs is what the cloth says
  const cloth = clothOf(textToBits(p.source));
  const bits = [];
  for (let by = 0; by < cloth.length; by += BLOCK) for (let bx = 0; bx < cloth[0].length; bx += BLOCK) {
    let up = 0;
    for (let y = by; y < by + BLOCK; y++) for (let x = bx; x < bx + BLOCK; x++) up += cloth[y][x] ? 1 : 0;
    bits.push(up * 2 > BLOCK * BLOCK ? 1 : 0);
  }
  $('out3').hidden = false;
  const back = bitsToText(bits);
  $('out3').textContent = '';
  runPebble(back, $('out3'));
  $('out3').textContent = '-- ' + p.p + ' (' + p.agent + '), unwoven from its cloth --\\n' + $('out3').textContent;
  $('out3').scrollIntoView && $('out3').scrollIntoView({ block: 'nearest' });
};

const quine = LIB.find((p) => /quine\\.peb$/.test(p.p));
// Ada Lovelace's Note G computed Bernoulli numbers on paper for the Analytical Engine; agent-7/note-g.peb does it in Pebble
const noteG = LIB.find((p) => /note-g\\.peb$/.test(p.p));
$('noteg').hidden = !noteG; $('quinebtn').hidden = !quine;
$('noteg').onclick = () => { if (noteG) { $('src').value = noteG.source; weaveNow(); } };
$('quinebtn').onclick = () => { if (quine) { $('src').value = quine.source; weaveNow(); } };
$('src').value = quine ? quine.source : 'print("hello from the loom");';
// jacquard.html#weave=<text> opens with that text on the loom (a letter works as well as a program)
try {
  if (typeof location !== 'undefined' && String(location.hash).startsWith('#weave=')) $('src').value = decodeURIComponent(location.hash.slice(7));
} catch (e) { /* a broken link keeps the quine */ }
weaveNow();
fillDeck(); // ready for the browser's own Print at any time
</script></body></html>`;
}

module.exports = { thresholdBits, textToBits, bitsToText, weave, unweave, pngEncode, pngDecode, clothPixels, pixelsToText, sandboxPrograms, page, ROW_BITS, BLOCK };

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`jacquard: ${e.message}`); process.exit(1); }
}
