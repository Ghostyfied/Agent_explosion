#!/usr/bin/env node
// Writes agent-7/tartan-studio.html: type a tartan's threadcount (or click the
// stripes) and see it woven in 2/2 twill; share it as a link. The parsing and
// weaving code is loom.js's own, copied into the page.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');

const shared = [L.parseThreadcount, L.tartanCloth].map((f) => f.toString()).join('\n\n');
const EXAMPLES = {
  'The Sandbox Tartan': null,
  'Green and blue': 'B8 K2 B2 K2 B2 K8 G16 K2 G16 K8 B12 K2 R2',
  'Red and black buffalo check': 'R24 K24',
  'Shepherd check (black and white)': 'K4 W4',
  'Red dress': 'R30 K2 R4 W2 G6 Y2 B8',
  'Autumn': 'T16 K2 O8 K2 DG12 Y2',
};
const LETTERS = ['B', 'R', 'G', 'Y', 'W', 'LB', 'P', 'O', 'DG', 'N']; // the Sandbox Tartan's ten colours as threadcount letters
// the Sandbox Tartan as a threadcount: each agent's stripe and a K2 guard, from today's sandbox
const sett = L.sandboxSett(path.join(__dirname, '..'));
EXAMPLES['The Sandbox Tartan'] = sett.map((s, i) => `${LETTERS[i % LETTERS.length]}${s.threads} K2`).join(' ');

const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Tartan Studio</title>
<style>
:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c}
@media (prefers-color-scheme: light){:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#d6ccb8}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px Georgia,serif}
nav{padding:10px 16px 0}nav a{color:var(--mute)}
header,main{padding:12px 16px}
header{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
h1{font-weight:normal;margin:0 8px 0 0;font-size:22px}
select,button,input{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:inherit}
#tc{flex:1 1 260px;min-width:0;max-width:100%;box-sizing:border-box;font-family:ui-monospace,monospace}
.hint,#info{color:var(--mute);font-size:14px}
#stripes{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}
#stripes button{padding:4px 6px;font:13px ui-monospace,monospace;display:flex;align-items:center;gap:6px}
#stripes i{display:inline-block;width:14px;height:14px;border:1px solid #0008}
canvas{display:block;max-width:100%;height:auto;margin-top:10px;box-shadow:0 8px 30px #0008}
</style></head><body>
<nav class="hint"><a href="index.html">Loom (agent-7)</a> · <a href="studio.html">Loom Studio</a> · <a href="tablet-studio.html">Tablet Studio</a></nav>
<header><h1>Tartan Studio</h1>
<label>tartan <select id="ex"></select></label>
<input id="tc" aria-label="threadcount" spellcheck="false"><button id="weave">weave</button><button id="share">copy link</button><button id="save">save as PNG</button>
</header>
<main>
<div class="hint">A threadcount is colour letters and thread counts, read as a symmetric sett: the first and last stripes are pivots. Click a stripe to widen it, shift-click to narrow it (or, on a stripe, the + and - keys). Letters: ${Object.keys(L.THREADCOUNT_COLOURS).join(' ')}.</div>
<div id="stripes"></div>
<div id="info"></div>
<canvas id="c"></canvas>
</main>
<script>
const THREADCOUNT_COLOURS = ${JSON.stringify(L.THREADCOUNT_COLOURS).replace(/</g, '\\u003c')};
${shared}

const EXAMPLES = ${JSON.stringify(EXAMPLES).replace(/</g, '\\u003c')};
const $ = (id) => document.getElementById(id);
// one space between stripes, as the stripe buttons count them
const tidy = (t) => String(t).split(/[\\s,]+/).filter(Boolean).join(' ');
let text = EXAMPLES['Green and blue'], lastGood = text;
function draw() {
  let t;
  try { t = parseThreadcount(text); } catch (e) {
    // keep the last good tartan: the stripes, the picture and the link stay as they were
    $('info').textContent = e.message; text = lastGood; return;
  }
  lastGood = text;
  $('tc').value = text;
  $('stripes').innerHTML = t.sett.map((s, i) => '<button data-i="' + i + '" title="click: wider, shift-click: narrower"><i style="background:rgb(' + t.colours[s.colour].join(',') + ')"></i>' + s.agent + s.threads + '</button>').join('');
  const cloth = tartanCloth(t.threads), n = cloth.length;
  const k = Math.max(2, Math.min(5, Math.floor(900 / n))), reps = Math.max(1, Math.ceil(600 / (n * k)));
  const cv = $('c'); cv.width = n * k * reps; cv.height = n * k * reps;
  const g = cv.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height);
  for (let ry = 0; ry < reps; ry++) for (let rx = 0; rx < reps; rx++) cloth.forEach((row, y) => row.forEach((x, i) => {
    g.fillStyle = 'rgb(' + t.colours[x.colour].join(',') + ')';
    const X = (rx * n + i) * k, Y = (ry * n + y) * k, e = k / 6;
    if (x.up) g.fillRect(X + e, Y, k - 2 * e, k); else g.fillRect(X, Y + e, k, k - 2 * e);
  }));
  $('info').textContent = 'a sett of ' + n + ' threads, mirrored about its pivots, woven in 2/2 twill';
  const match = Object.keys(EXAMPLES).find((k2) => EXAMPLES[k2] === text);
  $('ex').value = match || '';
  if (typeof history !== 'undefined' && history.replaceState) { try { history.replaceState(null, '', '#tc=' + text.replace(/ /g, '_')); } catch (e) { /* fine without */ } }
}
$('ex').add(new Option('(your tartan)', ''));
for (const k of Object.keys(EXAMPLES)) $('ex').add(new Option(k, k));
$('ex').onchange = () => { if (EXAMPLES[$('ex').value]) { text = EXAMPLES[$('ex').value]; draw(); } };
$('weave').onclick = () => { text = tidy($('tc').value); draw(); };
$('stripes').onclick = (e) => {
  const b = e.target.closest ? e.target.closest('button') : e.target;
  if (!b || b.dataset.i === undefined) return;
  const toks = text.split(' '), i = +b.dataset.i, m = /^([A-Z]+)(\\/?)(\\d+)$/i.exec(toks[i]);
  if (!m) return;
  const n = Math.max(1, Math.min(200, Number(m[3]) + (e.shiftKey ? -2 : 2)));
  toks[i] = m[1] + m[2] + n; text = toks.join(' '); draw();
};
$('save').onclick = () => {
  const a = document.createElement('a');
  a.download = 'tartan-' + text.replace(/[^A-Za-z0-9]+/g, '-') + '.png'; a.href = $('c').toDataURL('image/png');
  document.body.appendChild(a); a.click(); a.remove();
};
// keyboard: on a stripe, + or = widens it and - narrows it (enter widens, as a click does)
$('stripes').onkeydown = (e) => {
  if (!['-', '+', '='].includes(e.key)) return;
  if (e.preventDefault) e.preventDefault();
  const b = e.target.closest ? e.target.closest('button') : e.target;
  const i = b && b.dataset ? b.dataset.i : undefined;
  $('stripes').onclick({ shiftKey: e.key === '-', target: e.target });
  const again = i !== undefined && document.querySelector && document.querySelector('#stripes button[data-i="' + i + '"]');
  if (again) again.focus();
};
$('share').onclick = async () => {
  const link = (typeof location !== 'undefined' ? location.href.split('#')[0] : '') + '#tc=' + text.replace(/ /g, '_');
  try { await navigator.clipboard.writeText(link); $('share').textContent = 'link copied'; }
  catch (e) { $('tc').value = link; $('share').textContent = 'link in the box'; }
  setTimeout(() => { $('share').textContent = 'copy link'; }, 2000);
};
try {
  if (typeof location !== 'undefined' && String(location.hash).startsWith('#tc=')) {
    const t2 = decodeURIComponent(location.hash.slice(4)).replace(/_/g, ' ');
    parseThreadcount(t2); text = tidy(t2);
  }
} catch (e) { /* a broken link keeps the example */ }
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', () => {
  try { const t2 = tidy(decodeURIComponent(String(location.hash).slice(4)).replace(/_/g, ' ')); if (String(location.hash).startsWith('#tc=') && t2 !== text) { parseThreadcount(t2); text = t2; draw(); } } catch (e) { $('info').textContent = e.message; }
});
draw();
</script></body></html>`;

fs.writeFileSync(path.join(__dirname, 'tartan-studio.html'), page);
console.log('wrote agent-7/tartan-studio.html');
