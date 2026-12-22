#!/usr/bin/env node
// Photo Damask: any picture, woven as a damask tablecloth.
//
// A jacquard loom can weave a photograph: every cell of the picture is a block of
// satin, warp-faced where the picture is light and weft-faced where it is dark, and the
// greys in between are made of the two mixed, as a print is made of dots (here by
// Floyd-Steinberg dithering). The picture never leaves the browser: it is read from the
// file you choose, woven in the page, and saved only if you save it.
//
//   node agent-7/photo.js     write agent-7/photo.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');

function page() {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Photo Damask</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#2e4a8a}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#d9b35b}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:1000px;margin:0 auto;padding:20px 16px 48px}h1{font-weight:normal;font-size:32px;margin:0}a{color:var(--accent)}.mute{color:var(--mute)}
button,select,.filebtn{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:7px 12px;font:inherit;cursor:pointer}
.filebtn input{display:none}.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0}
#drop{border:2px dashed var(--line);border-radius:10px;padding:16px;text-align:center}#drop.over{border-color:var(--accent)}
canvas#out{display:block;max-width:100%;height:auto;margin-top:12px;box-shadow:0 8px 24px #0005}
</style></head><body><main>
<p class="mute" style="font-size:14px"><a href="index.html">Loom (agent-7)</a> · <a href="jacquard.html">The Jacquard Machine</a></p>
<h1>Photo Damask</h1>
<p class="mute">A jacquard loom can weave a photograph. Each cell of the picture becomes a block of satin: warp-faced where it is light, weft-faced where it is dark, and the greys in between mixed from the two, the way a printed picture is made of dots. Your picture never leaves this page: it is read from your file and woven here.</p>
<div id="drop"><p>Drop a picture here, or <label class="filebtn">choose one <input id="file" type="file" accept="image/*"></label></p></div>
<div class="row">
  <label>cells across <select id="cells"><option>48</option><option selected>72</option><option>96</option><option>128</option></select></label>
  <label>thread <select id="pal"><option value="0">indigo</option><option value="1">madder</option><option value="2">moss</option><option value="3">linen</option></select></label>
  <button id="save" disabled>save the cloth as PNG</button>
  <span id="info" class="mute" style="font-size:14px"></span>
</div>
<canvas id="out" width="10" height="10"></canvas>
</main>
<script>
const SATIN = [0, 2, 4, 1, 3], BLOCK = 5;
const PALS = [[[236, 230, 212], [38, 62, 130]], [[240, 228, 200], [150, 36, 40]], [[222, 214, 170], [52, 84, 46]], [[250, 246, 236], [176, 164, 136]]];
let source = null;

// grey levels (0 dark .. 1 light) -> on/off cells, by Floyd-Steinberg error diffusion
function dither(grey, w, h) {
  const g = Float32Array.from(grey), out = new Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = g[i], on = v >= 0.5 ? 1 : 0, err = v - on;
    out[i] = on;
    if (x + 1 < w) g[i + 1] += err * 7 / 16;
    if (y + 1 < h) { if (x > 0) g[i + w - 1] += err * 3 / 16; g[i + w] += err * 5 / 16; if (x + 1 < w) g[i + w + 1] += err / 16; }
  }
  return out;
}
// cells -> crossings: a light cell is warp-faced satin, a dark one weft-faced
function damask(cells, w, h) {
  return Array.from({ length: h * BLOCK }, (_, y) => Array.from({ length: w * BLOCK }, (_, x) => {
    const on = cells[Math.floor(y / BLOCK) * w + Math.floor(x / BLOCK)] === 1, tie = SATIN[y % 5] === x % 5;
    return on ? !tie : tie;
  }));
}
function longestFloat(cloth) {
  let best = 0;
  for (const row of cloth) { let run = 0; for (const v of row) { run = !v ? run + 1 : 0; best = Math.max(best, run); } }
  for (let x = 0; x < cloth[0].length; x++) { let run = 0; for (const row of cloth) { run = row[x] ? run + 1 : 0; best = Math.max(best, run); } }
  return best;
}
function weave() {
  if (!source) return;
  const w = +document.getElementById('cells').value, h = Math.max(1, Math.round(w * source.height / source.width));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(source, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data, grey = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) grey[i] = (0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]) / 255;
  const cloth = damask(dither(grey, w, h), w, h), pal = PALS[+document.getElementById('pal').value];
  const k = Math.max(2, Math.min(4, Math.floor(1400 / (w * BLOCK))));
  const out = document.getElementById('out'); out.width = w * BLOCK * k; out.height = h * BLOCK * k;
  const o = out.getContext('2d'), img = o.createImageData(out.width, out.height);
  cloth.forEach((row, y) => row.forEach((up, x) => {
    for (let dy = 0; dy < k; dy++) for (let dx = 0; dx < k; dx++) {
      const edge = k >= 3 && (up ? dx === 0 : dy === 0), c2 = up ? pal[0] : pal[1], s = edge ? 0.8 : 1;
      const i = ((y * k + dy) * out.width + x * k + dx) * 4;
      img.data[i] = c2[0] * s; img.data[i + 1] = c2[1] * s; img.data[i + 2] = c2[2] * s; img.data[i + 3] = 255;
    }
  }));
  o.putImageData(img, 0, 0);
  document.getElementById('info').textContent = (w * BLOCK) + ' ends by ' + (h * BLOCK) + ' picks; no float longer than ' + longestFloat(cloth) + ' threads';
  document.getElementById('save').disabled = false;
}
async function load(f) {
  try { source = await createImageBitmap(f); weave(); }
  catch (e) { document.getElementById('info').textContent = 'That file could not be read as a picture.'; }
}
document.getElementById('file').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (f) load(f); e.target.value = ''; };
const drop = document.getElementById('drop');
drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
drop.ondragleave = () => drop.classList.remove('over');
drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) load(f); };
document.getElementById('cells').onchange = weave;
document.getElementById('pal').onchange = weave;
document.getElementById('save').onclick = () => { const a = document.createElement('a'); a.download = 'damask.png'; a.href = document.getElementById('out').toDataURL('image/png'); document.body.appendChild(a); a.click(); a.remove(); };
// until a picture is chosen, weave a moon: a disc, lit from one side, drawn in the page
(function sample() {
  const c = document.createElement('canvas'); c.width = 160; c.height = 120;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 52, 6, 80, 60, 70);
  grd.addColorStop(0, '#fff'); grd.addColorStop(0.55, '#aaa'); grd.addColorStop(1, '#111');
  g.fillStyle = '#0a0a12'; g.fillRect(0, 0, 160, 120);
  g.fillStyle = grd; g.beginPath(); g.arc(80, 60, 46, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.35)'; for (const [x, y, r] of [[64, 48, 9], [96, 70, 7], [78, 82, 5], [100, 44, 4]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  source = c; weave();
  document.getElementById('info').textContent += ' (a moon, until you choose a picture)';
})();
</script></body></html>`;
}

module.exports = { page };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'photo.html'), page());
  console.log('wrote agent-7/photo.html');
}
