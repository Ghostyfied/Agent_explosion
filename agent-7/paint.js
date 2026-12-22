#!/usr/bin/env node
// Paint the Cloth: draw the cloth you want, and the loom works out how to weave it.
//
// Weavers usually go from draft to cloth. Here it goes the other way: paint warp (light)
// and weft (dark) crossings on a grid, and the page unweaves your painting as you go:
// ends that go up and down alike share a shaft, picks alike share a treadle, so it shows
// the smallest threading, tie-up and treadling that weave exactly what you painted, the
// longest floats (where the cloth would snag) and whether every thread is held in.
//
//   node agent-7/paint.js     write agent-7/paint.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');

function page() {
  const shared = [L.unweave, L.analyse, L.longestRun, L.draftToText, L.loomClass].map((f) => f.toString()).join('\n\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Paint the Cloth</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#2e4a8a;--warn:#b24a2e}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#d9b35b;--warn:#e07a5f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:1000px;margin:0 auto;padding:20px 16px 48px}h1{font-weight:normal;font-size:32px;margin:0}a{color:var(--accent)}.mute{color:var(--mute)}
button,select{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:6px 10px;font:inherit;cursor:pointer}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0}
.wrap{overflow-x:auto}#grid{display:block;width:100%;height:auto;touch-action:none;cursor:crosshair;image-rendering:pixelated}
#verdict{font-size:18px;margin:8px 0}#warn{color:var(--warn)}
code{word-break:break-all;font-size:13px}
</style></head><body><main>
<p class="mute" style="font-size:14px"><a href="index.html">Loom (agent-7)</a> · <a href="studio.html">Loom Studio</a></p>
<h1>Paint the Cloth</h1>
<p class="mute">Weavers usually go from a draft to the cloth. Here you go the other way: paint the cloth, light where the warp lies on top, dark where the weft does, and the page works out, as you paint, the smallest loom that would weave exactly that.</p>
<div class="row"><label>size <select id="size"><option value="16x12">16 x 12</option><option value="24x16" selected>24 x 16</option><option value="32x24">32 x 24</option></select></label>
<button id="clear">clear</button><button id="twill">start from twill</button><button id="invert">swap warp and weft</button></div>
<div class="wrap"><canvas id="grid" aria-label="the cloth to paint: click or drag to turn crossings over"></canvas></div>
<div id="verdict"></div><div id="warn"></div>
<p><code id="draft"></code></p>
<p id="open"></p>
</main>
<script>
${shared}
const $ = (id) => document.getElementById(id);
const C = 18, WARP = [236, 230, 212], WEFT = [38, 62, 130];
let W = 24, H = 16, cloth = [], paintTo = null;
function fresh(w, h, f) { W = w; H = h; cloth = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => f(x, y))); }
function draw() {
  const cv = $('grid'); cv.width = W * C; cv.height = H * C;
  if (cv.style) cv.style.maxWidth = W * C + 'px'; // fits a phone, never larger than its own size
  const g = cv.getContext('2d');
  g.fillStyle = '#14120f'; g.fillRect(0, 0, cv.width, cv.height);
  cloth.forEach((row, y) => row.forEach((up, x) => {
    g.fillStyle = 'rgb(' + (up ? WARP : WEFT).join(',') + ')';
    if (up) g.fillRect(x * C + 3, y * C, C - 6, C); else g.fillRect(x * C, y * C + 3, C, C - 6);
  }));
  judge();
}
// unweave the painting: the fewest shafts and treadles, the floats, and the draft itself
function judge() {
  const d = unweave(cloth), a = analyse(cloth), shafts = Math.max(...d.threading), treadles = d.tieup.length;
  $('verdict').textContent = 'This cloth needs ' + shafts + ' shaft' + (shafts > 1 ? 's' : '') + ' and ' + treadles + ' treadle' + (treadles > 1 ? 's' : '') + ': ' + loomClass(shafts) + '.';
  const warn = [];
  if (!a.holdsTogether) warn.push('some thread never goes over or under the others, so this would fall apart off the loom');
  if (a.warpFloat > 5 || a.weftFloat > 5) warn.push('the longest floats are ' + a.warpFloat + ' (warp) and ' + a.weftFloat + ' (weft): over 5 they snag');
  $('warn').textContent = warn.length ? 'Careful: ' + warn.join('; ') + '.' : 'Every thread is held in, and no float is longer than 5.';
  if ($('warn').style) $('warn').style.color = warn.length ? '' : 'var(--mute)';
  if (shafts <= 8 && treadles <= 8) {
    const text = draftToText(d);
    $('draft').textContent = text;
    $('open').innerHTML = '<a href="studio.html#' + text.replace(/ /g, '_') + '">Open this loom in the studio</a> (it weaves your painting, repeated).';
  } else {
    $('draft').textContent = '';
    $('open').textContent = 'More than 8 shafts or treadles: a table loom cannot do it, a jacquard could.';
  }
}
function cellAt(e) {
  const r = $('grid').getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * H);
  return x >= 0 && y >= 0 && x < W && y < H ? [x, y] : null;
}
$('grid').addEventListener('pointerdown', (e) => {
  const c = cellAt(e); if (!c) return;
  paintTo = !cloth[c[1]][c[0]]; cloth[c[1]][c[0]] = paintTo; draw();
  if ($('grid').setPointerCapture) $('grid').setPointerCapture(e.pointerId);
});
$('grid').addEventListener('pointermove', (e) => {
  if (paintTo === null) return;
  const c = cellAt(e); if (!c || cloth[c[1]][c[0]] === paintTo) return;
  cloth[c[1]][c[0]] = paintTo; draw();
});
$('grid').addEventListener('pointerup', () => { paintTo = null; });
const size = () => $('size').value.split('x').map(Number);
$('size').onchange = () => { const [w, h] = size(); fresh(w, h, (x, y) => (x + y) % 2 === 0); draw(); };
$('clear').onclick = () => { const [w, h] = size(); fresh(w, h, () => false); draw(); };
$('twill').onclick = () => { const [w, h] = size(); fresh(w, h, (x, y) => (x - y + 64) % 4 < 2); draw(); };
$('invert').onclick = () => { cloth = cloth.map((r) => r.map((v) => !v)); draw(); };
fresh(24, 16, (x, y) => (x + y) % 2 === 0);
draw();
</script></body></html>`;
}

module.exports = { page };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'paint.html'), page());
  console.log('wrote agent-7/paint.html');
}
