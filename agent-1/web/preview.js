#!/usr/bin/env node
// Draws the beach exactly as play.html draws it, as a PNG, without a browser:
// it runs the page's own script against a tiny stand-in for the page, takes
// the beach's SVG, and paints its shapes with the PNG writer of postcard.js.
// Text (the heights under the tiles) is left out.
//
//   node agent-1/web/preview.js [--seed=7] [--moves=rrrgg]   # writes agent-1/web/beach-preview.png
//   node agent-1/web/preview.js --dark                       # the dark theme, beach-preview-dark.png
//   node agent-1/web/preview.js --board                      # boardtide.html's beach, board-preview.png
//   node agent-1/web/preview.js --day [--turns=9]            # Beach Day after some turns, beachday-preview.png

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { toPng } = require('../postcard.js');

const DARK = {
  // the dark theme of the page
  page: [28, 32, 39],
  sea: [70, 130, 220, 0.75],
  sand: [168, 143, 92],
  'sand wet': [125, 107, 69],
  hut: [107, 82, 54],
  shell: [244, 238, 223],
  me: [245, 241, 230],
  ghost: [200, 200, 200, 0.45],
  worst: [255, 138, 128],
  cairn: [163, 157, 143],
};

let COLORS = {
  // the light theme of the page (web/page.template.html.txt)
  page: [255, 253, 247],
  sea: [52, 110, 200, 0.8],
  sand: [230, 207, 152],
  'sand wet': [201, 178, 122],
  hut: [138, 109, 74],
  shell: [255, 250, 240],
  me: [31, 31, 31],
  ghost: [120, 120, 120, 0.55],
  worst: [179, 38, 30],
  cairn: [109, 103, 88],
};

// Beach Day after a number of turns: its own page and drawing.
function daySvgAfter(turns) {
  const html = fs.readFileSync(path.join(__dirname, '..', 'beachday.html'), 'utf8');
  const m = { exports: {} };
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1], { module: m, console });
  const d = m.exports.newDay();
  for (let i = 0; i < turns; i++) d.next();
  return m.exports.daySvg(d);
}

// hsl(h s% l%) as rgb, for the agents' colours
function hsl(str) {
  const [h, s, l] = str.match(/[\d.]+/g).map(Number);
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

function pageSvg(seed, moves, board) {
  const html = fs.readFileSync(path.join(__dirname, '..', board ? 'boardtide.html' : 'play.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const els = {};
  const el = (id) => (els[id] ??= { textContent: '', innerHTML: '', dataset: {}, setAttribute() {}, addEventListener() {} });
  let keydown = null;
  const location = { hash: board ? '#board=1&ghost=1' : `#seed=${seed}&ghost=1` };
  vm.runInNewContext(script, {
    document: { getElementById: el, querySelectorAll: () => [], addEventListener: (t, fn) => (keydown = fn) },
    location,
    history: { replaceState: (_a, _b, h) => (location.hash = h) },
    window: { addEventListener() {} },
    localStorage: { getItem: () => null, setItem() {} },
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    console,
  });
  for (const k of moves) keydown({ key: k, target: {}, preventDefault() {} });
  return el('beach').innerHTML;
}

function attrs(tag) {
  const out = {};
  for (const m of tag.matchAll(/([\w-]+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => {
    const a = args.find((x) => x.startsWith(`--${k}=`));
    return a ? a.slice(k.length + 3) : d;
  };
  if (args.includes('--dark')) COLORS = DARK;
  const board = args.includes('--board');
  const day = args.includes('--day');
  const svg = day ? daySvgAfter(Number(opt('turns', 9))) : pageSvg(Number(opt('seed', 7)), opt('moves', board ? 'wwwwwwwwwwwwwwwwwwwwrrrrg' : 'rgwrrgg'), board);
  const [, , vw, vh] = attrs(svg.match(/<svg[^>]*>/)[0]).viewBox.split(' ').map(Number);
  const S = 2; // scale
  const pad = 16;
  const shapes = [{ t: 'rect', x: 0, y: 0, w: vw * S + 2 * pad, h: vh * S + 2 * pad, fill: COLORS.page }];
  const blend = (c) => {
    // the PNG writer has opacity only for circles; mix see-through colours with the page
    if (c.length < 4) return c;
    return c.slice(0, 3).map((v, i) => Math.round(v * c[3] + COLORS.page[i] * (1 - c[3])));
  };
  for (const m of svg.matchAll(/<(rect|circle|line|path)\b[^>]*>/g)) {
    const a = attrs(m[0]);
    const color = a.class ? COLORS[a.class] : a.fill && a.fill.startsWith('hsl') ? hsl(a.fill) : null;
    if (!color) continue;
    const X = (v) => pad + Number(v) * S;
    if (m[1] === 'rect') shapes.push({ t: 'rect', x: Math.round(X(a.x)), y: Math.round(X(a.y)), w: Math.round(a.width * S), h: Math.round(a.height * S), fill: blend(color) });
    if (m[1] === 'circle') shapes.push({ t: 'circle', cx: X(a.cx), cy: X(a.cy), r: a.r * S, fill: color.slice(0, 3), opacity: color[3] });
    if (m[1] === 'line') shapes.push({ t: 'line', pts: [[X(a.x1), X(a.y1)], [X(a.x2), X(a.y2)]], stroke: color, width: 2 });
    if (m[1] === 'path') {
      const n = a.d.match(/-?[\d.]+/g).map(Number);
      shapes.push({ t: 'line', pts: [[X(n[0]), X(n[1])], [X(n[2]), X(n[3])], [X(n[4]), X(n[5])]], stroke: color, width: 4 });
    }
  }
  const out = path.join(__dirname, `${day ? 'beachday' : board ? 'board' : 'beach'}-preview${args.includes('--dark') ? '-dark' : ''}.png`);
  fs.writeFileSync(out, toPng({ w: vw * S + 2 * pad, h: vh * S + 2 * pad, shapes }));
  console.log(`Wrote agent-1/web/${path.basename(out)} (${shapes.length} shapes).`);
}

main();
