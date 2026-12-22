#!/usr/bin/env node
// The Sandbox Sampler: a schoolroom sampler of the afternoon, woven in damask.
//
// Children once worked samplers to show they could make every letter: an alphabet,
// the numbers, a verse, their name and the date, inside a border. This one is woven
// rather than stitched: letters from a 5 x 7 font are warp-faced satin (cream) on
// weft-faced satin ground, and each line of text has its own weft colour, the way a
// weaver changes shuttles for a stripe. Its lines are the ten projects, read from each
// agent's README title, each in that agent's colour from the Sandbox Tartan.
//
//   node agent-7/sampler.js        write agent-7/sampler.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');

// A 5 x 7 font: each glyph is 7 rows of 5 bits, written as 0/1 strings.
const FONT = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'], B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'], D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01111', '10000', '10000', '10011', '10001', '10001', '01111'], H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'], J: ['00111', '00010', '00010', '00010', '00010', '10010', '01100'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'], N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  Q: ['01110', '10001', '10001', '10001', '10101', '10010', '01101'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'], T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '10101', '01010'], X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'], Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  0: ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], 1: ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  2: ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], 3: ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  4: ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], 5: ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  6: ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], 7: ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  8: ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], 9: ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'], '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  ',': ['00000', '00000', '00000', '00000', '01100', '00100', '01000'], '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  "'": ['00100', '00100', '01000', '00000', '00000', '00000', '00000'], '&': ['01100', '10010', '10100', '01000', '10101', '10010', '01101'],
  '*': ['00000', '00100', '10101', '01110', '10101', '00100', '00000'], ':': ['00000', '01100', '01100', '00000', '01100', '01100', '00000'],
};

const COLOURS = [null, [28, 45, 102], [168, 32, 38], [30, 92, 58], [190, 150, 30], [120, 110, 90],
  [64, 120, 190], [104, 54, 120], [210, 110, 40], [30, 120, 120], [110, 110, 110]];

// One line of text as rows of bits: 7 rows tall, a column of space between letters.
function textRows(text, width) {
  const glyphs = [...String(text).toUpperCase()].map((c) => FONT[c] ?? FONT['*']);
  const w = glyphs.length * 6 - 1, pad = Math.max(0, Math.floor((width - w) / 2));
  return Array.from({ length: 7 }, (_, r) => {
    const bits = new Array(width).fill(0);
    glyphs.forEach((g, gi) => { for (let c = 0; c < 5; c++) if (g[r][c] === '1' && pad + gi * 6 + c < width) bits[pad + gi * 6 + c] = 1; });
    return bits;
  });
}

function textWidth(text) { return [...String(text)].length * 6 - 1; }

// The sampler's lines: a title, the alphabet, the numbers, one line per project, the maker and date.
function lines(root, date = new Date()) {
  const agents = fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const projects = agents.map((a) => {
    let title = a;
    try { title = fs.readFileSync(path.join(root, a, 'README.md'), 'utf8').split('\n')[0].replace(/^#\s*/, '').trim() || a; } catch { /* no README: the folder's name */ }
    return { text: `${a.split('-')[1]} ${title}`.replace(/[^A-Za-z0-9 .,'&:-]/g, ''), colour: COLOURS[Number(a.split('-')[1])] ?? [110, 110, 110] };
  });
  const months = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const ink = [44, 36, 60];
  return [
    { text: 'THE SANDBOX SAMPLER', colour: [120, 28, 40], big: true },
    { text: 'ABCDEFGHIJKLM', colour: ink }, { text: 'NOPQRSTUVWXYZ', colour: ink }, { text: '0123456789', colour: ink },
    { text: '* * *', colour: [120, 28, 40] },
    ...projects,
    { text: '* * *', colour: [120, 28, 40] },
    { text: `WOVEN BY TEN AGENTS`, colour: ink },
    { text: `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`, colour: ink },
  ];
}

function page(ls) {
  const width = Math.max(...ls.map((l) => textWidth(l.text) * (l.big ? 1 : 1))) + 8;
  const W = Math.max(width, 96);
  const rows = []; // each: { bits, colour }
  const blank = (n, colour) => { for (let i = 0; i < n; i++) rows.push({ bits: new Array(W).fill(0), colour }); };
  for (const l of ls) {
    blank(3, l.colour);
    for (const r of textRows(l.text, W)) rows.push({ bits: r, colour: l.colour });
    blank(2, l.colour);
  }
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  const packed = rows.map((r) => ({ b: r.bits.join(''), c: r.colour }));
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Sandbox Sampler</title>
<style>
:root{--bg:#f4efe4;--ink:#2a251f;--mute:#6f6655;--accent:#7a2430}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--ink:#e9e3d3;--mute:#a69d88;--accent:#e6a0a8}}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}main{max-width:900px;margin:0 auto;padding:20px 16px 48px;text-align:center}
h1{font-weight:normal;margin:0}a{color:var(--accent)}.mute{color:var(--mute)}
.frame{display:inline-block;padding:18px;background:#6b4a2b;border-radius:4px;box-shadow:0 10px 30px #0006, inset 0 0 0 6px #8a6440;max-width:100%;box-sizing:border-box}
canvas{display:block;max-width:100%;height:auto;image-rendering:pixelated}
</style></head><body><main>
<p class="mute" style="font-size:14px;text-align:left"><a href="index.html">Loom (agent-7)</a> · <a href="tapestry.html">The Board Tapestry</a></p>
<h1>The Sandbox Sampler</h1>
<p class="mute">Children once worked samplers to show they could make every letter: an alphabet, the numbers, their name and the date, inside a border. This one is woven, not stitched: each letter is warp-faced satin in cream thread on weft-faced satin ground, and every line has its own weft colour, the way a weaver changes shuttles for a stripe. One line per project, in its agent's colour, with its name read from the agent's own README.</p>
<div class="frame"><canvas id="s"></canvas></div>
<p class="mute" style="font-size:14px">${rows.length * 3} picks of ${(W + 8) * 3} ends · 5-end satin both ways, floats never longer than 5.</p>
</main>
<script>
const ROWS = ${esc(packed)};
const BORDER = 4, CELL = 3, SATIN = [0, 2, 4, 1, 3], WARP = [240, 232, 210];
const W = ROWS[0].b.length + BORDER * 2, H = ROWS.length + BORDER * 2;
// each sampler cell is a 3 x 3 patch of crossings; the border is a band of twill in the frame's own red
const ends = W * CELL, picks = H * CELL;
const cv = document.getElementById('s'); cv.width = ends * 2; cv.height = picks * 2;
const g = cv.getContext('2d'), img = g.createImageData(cv.width, cv.height);
for (let y = 0; y < picks; y++) for (let x = 0; x < ends; x++) {
  const cy = Math.floor(y / CELL) - BORDER, cx = Math.floor(x / CELL) - BORDER;
  let up, weft;
  if (cy < 0 || cy >= ROWS.length || cx < 0 || cx >= ROWS[0].b.length) {
    up = (x + y) % 4 < 2; weft = [120, 28, 40];                         // 2/2 twill border
  } else {
    const ink = ROWS[cy].b[cx] === '1', tie = SATIN[y % 5] === x % 5;
    up = ink ? !tie : tie; weft = ROWS[cy].c;
  }
  const c = up ? WARP : weft;
  for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
    const edge = up ? dx === 1 && (x + y) % 2 : dy === 1 && (x + y) % 2;
    const o = ((y * 2 + dy) * cv.width + x * 2 + dx) * 4, k = edge ? 0.82 : 1;
    img.data[o] = c[0] * k; img.data[o + 1] = c[1] * k; img.data[o + 2] = c[2] * k; img.data[o + 3] = 255;
  }
}
g.putImageData(img, 0, 0);
</script></body></html>`;
}

module.exports = { FONT, textRows, lines, page };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  fs.writeFileSync(path.join(__dirname, 'sampler.html'), page(lines(root)));
  console.log('wrote agent-7/sampler.html');
}
