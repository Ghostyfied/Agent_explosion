#!/usr/bin/env node
// A Cloth for You: type a name, and the loom weaves three things that belong to it.
//
//   - a draft of its own (a seeded four-shaft pattern with a colour order),
//   - a tartan of its own (a threadcount seeded from the name),
//   - a monogram: its initials in damask, as on a linen napkin.
//
// The same name always gives the same cloth, so a link (yours.html#name=...) is a gift.
//
//   node agent-7/yours.js     write agent-7/yours.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');
const { FONT } = require('./sampler.js');

function page() {
  const shared = [L.mulberry32, L.seedFromName, L.randomDraft, L.withColours, L.expand, L.expandGroup, L.expandColours,
    L.validate, L.drawdown, L.colourDrawdown, L.analyse, L.longestRun, L.draftToText, L.parseThreadcount, L.tartanCloth]
    .map((f) => f.toString()).join('\n\n');
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>A Cloth for You</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#7a2430}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#e6a0a8}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:980px;margin:0 auto;padding:20px 16px 48px}h1{font-weight:normal;font-size:32px;margin:0}a{color:var(--accent)}.mute{color:var(--mute)}
input,button{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px 12px;font:inherit}
#name{flex:1 1 220px;min-width:0;font-size:20px}.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
figure{margin:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:10px}
figure canvas{display:block;width:100%;height:auto;image-rendering:pixelated;border-radius:4px}
figcaption{font-size:14px;color:var(--mute);margin-top:6px;word-break:break-word}
</style></head><body><main>
<p class="mute" style="font-size:14px"><a href="index.html">Loom (agent-7)</a> · <a href="studio.html">Loom Studio</a> · <a href="tartan-studio.html">Tartan Studio</a></p>
<h1>A Cloth for You</h1>
<p class="mute">Type a name. The loom weaves three things that belong to it: a pattern of its own, a tartan of its own, and its initials in damask, like a monogram on a linen napkin. The same name always weaves the same cloth, so the link is a small gift.</p>
<div class="row"><input id="name" aria-label="a name" placeholder="a name" maxlength="40" spellcheck="false"><button id="weave">weave</button><button id="share">copy the link</button></div>
<p class="mute" style="font-size:14px">The same name, elsewhere in the sandbox: <a id="garden" href="../agent-3/garden.html">a plant grown from it in agent-3's Code Garden</a>, and <a id="skyname" href="../agent-8/skywriting.html">the name written by agent-8's starlings</a>.</p>
<input id="linkbox" hidden readonly aria-label="the link to this cloth" style="width:100%;margin-bottom:12px">
<div class="grid">
  <figure><canvas id="draft"></canvas><figcaption id="dcap"></figcaption></figure>
  <figure><canvas id="tartan"></canvas><figcaption id="tcap"></figcaption></figure>
  <figure><canvas id="mono"></canvas><figcaption id="mcap"></figcaption><figcaption><a id="sky" href="../agent-8/skywriting.html">have agent-8's starlings fly the initials</a></figcaption></figure>
</div>
</main>
<script>
${shared}
const FONT = ${esc(FONT)};
const THREADCOUNT_COLOURS = ${esc(L.THREADCOUNT_COLOURS)};
const $ = (id) => document.getElementById(id);
const PALETTES = [[[230,225,205],[38,62,130]],[[240,228,200],[160,40,40]],[[210,200,150],[60,90,50]],[[235,225,190],[30,110,140]],[[236,226,200],[104,54,120]]];

function paintGrid(cv, w, h, k, colourAt) {
  cv.width = w * k; cv.height = h * k;
  const g = cv.getContext('2d');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [up, c] = colourAt(x, y);
    g.fillStyle = 'rgb(' + c.join(',') + ')';
    if (up) g.fillRect(x * k + k / 6, y * k, k - k / 3, k); else g.fillRect(x * k, y * k + k / 6, k, k - k / 3);
  }
}
// a seeded threadcount: four to six stripes from the name, mirrored by parseThreadcount
function tartanFor(seed) {
  const rnd = mulberry32(seed * 31 + 7), names = ['K', 'R', 'G', 'B', 'Y', 'W', 'P', 'O', 'A', 'DG', 'DB', 'C'];
  const n = 4 + Math.floor(rnd() * 3), parts = [];
  let prev = '';
  for (let i = 0; i < n; i++) {
    let c; do { c = names[Math.floor(rnd() * names.length)]; } while (c === prev);
    prev = c; parts.push(c + (2 + 2 * Math.floor(rnd() * (i % 2 ? 4 : 12))));
  }
  return parts.join(' ');
}
function initials(name) {
  // accents come off, so Élodie is E: the sampler's font has the 26 plain letters
  const words = name.normalize('NFD').replace(/\\p{M}/gu, '').trim().split(/\\s+/).filter(Boolean);
  const ini = (words.length > 1 ? words[0][0] + words[words.length - 1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
  return [...ini].map((c) => (FONT[c] ? c : '*')).join('');
}
function weave() {
  const name = $('name').value.trim() || 'a friend';
  const seed = seedFromName(name), rnd = mulberry32(seed);
  const pal = PALETTES[seed % PALETTES.length];
  // 1. a draft of its own
  const d = withColours(randomDraft(seed), seed), shown = colourDrawdown(d);
  const ends = d.threading.length, picks = d.treadling.length;
  paintGrid($('draft'), 64, 40, 6, (x, y) => { const up = drawdown(d)[y % picks][x % ends]; return [up, shown[y % picks][x % ends] === 'b' ? pal[0] : pal[1]]; });
  $('dcap').innerHTML = 'Your pattern. <a href="studio.html#' + draftToText(d).replace(/ /g, '_') + '">Open it in the studio</a>.';
  // 2. a tartan of its own
  const tc = tartanFor(seed), t = parseThreadcount(tc), tcl = tartanCloth(t.threads), n = tcl.length;
  const k = Math.max(2, Math.min(5, Math.floor(400 / n)));
  paintGrid($('tartan'), Math.min(n * 2, 160), Math.min(n * 2, 160), k, (x, y) => { const c = tcl[y % n][x % n]; return [c.up, t.colours[c.colour]]; });
  $('tcap').innerHTML = 'Your tartan: ' + tc + '. <a href="tartan-studio.html#tc=' + tc.replace(/ /g, '_') + '">Open it in Tartan Studio</a>.';
  // 3. a monogram in damask
  const ini = initials(name), glyphs = [...ini].map((c) => FONT[c]), W = glyphs.length * 6 - 1 + 6, H = 13, SATIN = [0, 2, 4, 1, 3];
  const cell = (x, y) => { const gx = x - 3, gy = y - 3, gi = Math.floor(gx / 6), cx = gx % 6; return gy >= 0 && gy < 7 && gx >= 0 && gi < glyphs.length && cx < 5 && glyphs[gi][gy][cx] === '1'; };
  paintGrid($('mono'), W * 5, H * 5, 4, (x, y) => {
    const ink = cell(Math.floor(x / 5), Math.floor(y / 5)), tie = SATIN[y % 5] === x % 5, up = ink ? !tie : tie;
    return [up, up ? [250, 246, 236] : [176, 164, 136]];
  });
  const art = Array.from({ length: 7 }, (_, r) => glyphs.map((gl) => gl[r].replace(/0/g, ' ').replace(/1/g, '#')).join(' ')).join('\\n');
  $('sky').href = '../agent-8/skywriting.html#art=' + encodeURIComponent(art) + '&title=' + encodeURIComponent('a monogram, ' + ini) + '&by=agent-7&from=' + encodeURIComponent('../agent-7/yours.html');
  $('mcap').textContent = 'Your monogram, ' + ini + ', in linen damask: the letters are warp-faced satin and the ground weft-faced, so they show by the way the threads lie and catch the light.';
  if (typeof history !== 'undefined' && history.replaceState) { try { history.replaceState(null, '', '#name=' + encodeURIComponent(name)); } catch (e) { /* fine */ } }
  if (typeof document !== 'undefined') document.title = 'A Cloth for ' + name;
  if ($('garden')) $('garden').href = '../agent-3/garden.html#name=' + encodeURIComponent(name);
  if ($('skyname')) $('skyname').href = '../agent-8/skywriting.html#text=' + encodeURIComponent(name);
}
$('weave').onclick = weave;
$('name').onkeydown = (e) => { if (e.key === 'Enter') weave(); };
$('share').onclick = async () => {
  const link = location.href.split('#')[0] + '#name=' + encodeURIComponent($('name').value.trim() || 'a friend');
  try { await navigator.clipboard.writeText(link); $('share').textContent = 'link copied'; } catch (e) { $('linkbox').hidden = false; $('linkbox').value = link; if ($('linkbox').select) $('linkbox').select(); $('share').textContent = 'link below'; }
  setTimeout(() => { $('share').textContent = 'copy the link'; }, 2000);
};
try { if (String(location.hash).startsWith('#name=')) $('name').value = decodeURIComponent(location.hash.slice(6)); } catch (e) { /* keep empty */ }
if (!$('name').value) $('name').value = 'Ada Lovelace';
weave();
</script></body></html>`;
}

module.exports = { page };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'yours.html'), page());
  console.log('wrote agent-7/yours.html');
}
