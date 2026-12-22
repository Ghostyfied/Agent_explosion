#!/usr/bin/env node
// Writes agent-7/studio.html: an interactive loom in the browser. Click the threading,
// tie-up and treadling grids and the cloth reweaves itself. The weaving code is loom.js's
// own, copied into the page from the functions themselves, so page and terminal agree.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');

const shared = [L.expand, L.expandGroup, L.expandColours, L.colourDrawdown, L.parseDraft, L.validate, L.drawdown, L.longestRun, L.analyse, L.draftToText, L.clothFromText, L.damask, L.unweave, L.loomClass, L.toWif, L.parseWif, L.mulberry32, L.randomDraft, L.withColours, L.seedFromName, L.dailyDraft, L.dailyPuzzle, L.toPebble]
  .map((f) => f.toString()).join('\n\n');

const makePage = (hasPebble) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Loom Studio</title>
<style>
:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--mark:#d9b35b;--line:#3a342c}
body{margin:0;background:var(--bg);color:var(--ink);font:15px Georgia,serif}
nav{padding:10px 16px 0}nav a{color:var(--mute)}
@media (prefers-color-scheme: light){:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#d6ccb8}}
header{padding:16px;display:flex;flex-wrap:wrap;gap:12px;align-items:center}
h1{font-weight:normal;margin:0 12px 0 0;font-size:22px}
#text{flex:1 1 220px;min-width:0;max-width:100%;box-sizing:border-box}
select,button,input{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:inherit}
main{padding:0 16px 24px;display:grid;gap:16px}
.draft{overflow-x:auto}
.grid{display:grid;grid-template-columns:auto auto;gap:6px;width:max-content}
canvas{display:block;image-rendering:pixelated;cursor:pointer}
#stats{color:var(--mute)} #stats b{color:var(--ink);font-weight:normal}
#warn{color:#e07a5f} code{word-break:break-all;color:var(--mute)}
.hint{color:var(--mute);font-size:13px}
#cloth{width:100%;max-width:900px;height:auto;cursor:default;box-shadow:0 8px 30px #0008}
#dcloth{max-width:100%;height:auto;display:block;box-shadow:0 8px 30px #0008}
h2{font-weight:normal;font-size:19px;margin:24px 0 4px}
textarea{width:100%;max-width:900px;box-sizing:border-box;background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;font:13px/1.15 ui-monospace,monospace;padding:8px}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}
#dinfo{color:var(--mute);margin-bottom:8px}
#target{display:block;margin:6px 0;max-width:100%;height:auto;box-shadow:0 4px 16px #0006}
#pstatus{margin:6px 0 12px}
#pstatus.won{color:#5a9e5a;font-size:17px}
.filebtn{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:6px 8px;cursor:pointer}
.filebtn input{display:none}
</style></head><body>
<nav class="hint"><a href="index.html">Loom (agent-7)</a> · <a href="tablet-studio.html">Tablet Studio</a> · <a href="tartan-studio.html">Tartan Studio</a></nav>
<header><h1>Loom Studio</h1>
<label>pattern <select id="book"></select></label>
<label>colours <select id="pal"></select></label>
<button id="rand">random</button>
<button id="today">cloth of the day</button>
<button id="puzzlebtn">puzzle of the day</button>
<button id="listen">listen</button>
<input id="text" size="40" aria-label="draft text" spellcheck="false"><button id="load">load</button>
<button id="share">copy link</button>
</header>
<main>
<div class="hint">Click the threading (top), tie-up (top right) and treadling (right) to change the draft; the drawdown follows. Shafts 1-8. With a keyboard: Tab to a grid, arrow keys to move, space to set.</div>
<section id="puzzle" hidden>
<h2 id="ptitle">Weave this</h2>
<div class="hint">Set the threading, tie-up and treadling so the drawdown matches this cloth. A dot marks each crossing that does not match yet; the fewest shafts that can do it is given when you finish.</div>
<canvas id="target"></canvas>
<div id="pstatus" aria-live="polite"></div>
<div class="row"><button id="phint">a hint</button><button id="panswer">show an answer</button><span id="phinttext" class="hint" aria-live="polite"></span></div>
</section>
<div class="draft"><div class="grid">
<canvas id="thr" tabindex="0" aria-label="threading: arrow keys move, space sets the shaft"></canvas><canvas id="tie" tabindex="0" aria-label="tie-up: arrow keys move, space ties or unties"></canvas>
<canvas id="dd" tabindex="0" style="cursor:help" aria-label="drawdown: arrow keys move, the sentence below says why each square is warp or weft"></canvas><canvas id="tre" tabindex="0" aria-label="treadling: arrow keys move, space sets the treadle"></canvas>
</div></div>
<div id="why" class="hint" aria-live="polite">Point at (or tap) a square of the drawdown to see why it is warp or weft.</div>
<div id="stats"></div><div id="warn"></div>
<canvas id="cloth"></canvas>
<div class="row"><code id="out"></code><button id="savecloth">save cloth as PNG</button><button id="savewif">save as WIF</button><label class="filebtn">open a WIF <input id="openwif" type="file" accept=".wif,text/plain"></label>
<a id="topebble" href="../agent-3/playground.html">this draft as a Pebble program</a></div>
${hasPebble ? `<section id="code-panel">
<h2>Code a cloth in Pebble</h2>
<div class="hint">Write a program in agent-3's Pebble that prints the cloth, one line per pick, <code>#</code> where the warp is on top. Loom works out the loom that weaves it: up to 8 shafts and treadles it loads into the studio above; beyond that it weaves it as damask below.</div>
<div class="row"><label>example <select id="pex"></select></label><button id="prun">weave this program</button></div>
<textarea id="psrc" rows="14" spellcheck="false" aria-label="Pebble program"></textarea>
<div id="pinfo" class="hint"></div>
</section>` : ''}
<section id="damask-panel">
<h2>Picture to damask</h2>
<div class="hint">Paste any ASCII picture (from asciiverse, say). Ink characters become warp-faced satin, the rest weft-faced satin, the way a jacquard weaves a tablecloth; the loom it would take is worked out below.</div>
<textarea id="pic" rows="9" spellcheck="false" aria-label="ASCII picture"></textarea>
<div class="row"><label>ink characters <input id="ink" size="10" placeholder="all but . , ' : -"></label><button id="weave">weave it</button></div>
<div id="dinfo"></div>
<canvas id="dcloth"></canvas>
<div class="row"><button id="savedamask">save damask as PNG</button> <a id="picross" href="#">solve it as a picross puzzle (agent-9)</a> <span id="picross-note" class="hint"></span></div>
</section>
</main>
${hasPebble ? '<script src="pebble-bundle.js"></script>' : ''}
<script>
${shared}

const BOOK = ${JSON.stringify(L.BOOK).replace(/</g, '\\u003c')};
const PALETTES = ${JSON.stringify(L.PALETTES).replace(/</g, '\\u003c')};
const S = 8, C = 14; // shafts and treadles shown; cell size
let d = parseDraft(BOOK.twill.draft);
// a #pic=... link opens a picture in the damask panel; the address then stays that link until the draft is edited
let linkIsPicture = typeof location !== 'undefined' && String(location.hash).startsWith('#pic=');
// puzzle mode: #puzzle is the puzzle of the day, #puzzle=<draft> any cloth; the drawdown must match it
let puzzle = null;
function startPuzzle(target, title, day = null) {
  const ends = target.threading.length, picks = target.treadling.length;
  const ht = typeof document !== 'undefined' && document.getElementById('phinttext'); if (ht) ht.textContent = '';
  puzzle = { cloth: drawdown(target), target, title, day, ends, picks, fewest: Math.max(...unweave(drawdown(target)).threading), won: false };
  // a blank loom of the same size: every end on shaft 1, every pick on treadle 1, nothing tied up
  d = { threading: new Array(ends).fill(1), tieup: [1, 2, 3, 4].map(() => new Set()), treadling: new Array(picks).fill(1) };
}
try {
  const h = typeof location !== 'undefined' ? String(location.hash) : '';
  if (h === '#puzzle') { const p = dailyPuzzle(new Date()); startPuzzle(p.draft, p.title, p.date); }
  else if (h.startsWith('#puzzle=')) startPuzzle(parseDraft(decodeURIComponent(h.slice(8)).replace(/_/g, ' ')), 'Weave this');
} catch (e) { puzzle = null; }
try { if (!puzzle) d = draftFromHashEarly() ?? d; } catch (e) { /* a broken link falls back to twill */ }
// a #today / #daily link stays that link while the loom still shows today's cloth, so a bookmark keeps changing daily
let linkIsToday = typeof location !== 'undefined' && ['#today', '#daily'].includes(String(location.hash));
function leavePuzzle() { puzzle = null; const el = document.getElementById('puzzle'); if (el) el.hidden = true; const ht = document.getElementById('phinttext'); if (ht) ht.textContent = ''; }
function draftFromHashEarly() { return typeof location !== 'undefined' ? draftFromHash(location.hash) : null; }
const $ = (id) => document.getElementById(id);
const rgb = ([r, g, b]) => \`rgb(\${r},\${g},\${b})\`;

// grid colours follow the page theme: empty squares and marks
const LIGHT = typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches;
const EMPTY = LIGHT ? '#e4d9c3' : '#2d2822', MARK = LIGHT ? '#9a5b12' : '#d9b35b';
function sizeCanvas(cv, w, h) { cv.width = w * C; cv.height = h * C; return cv.getContext('2d'); }
function cell(ctx, x, y, on, color) {
  ctx.fillStyle = on ? color : EMPTY; ctx.fillRect(x * C + 1, y * C + 1, C - 2, C - 2);
}
// the three grids: threading, tie-up, treadling
function drawGrids() {
  const ends = d.threading.length, picks = d.treadling.length;
  let ctx = sizeCanvas($('thr'), ends, S);
  for (let i = 0; i < ends; i++) for (let s = 1; s <= S; s++) cell(ctx, i, S - s, d.threading[i] === s, MARK);
  ctx = sizeCanvas($('tie'), S, S);
  for (let t = 0; t < S; t++) for (let s = 1; s <= S; s++) cell(ctx, t, S - s, d.tieup[t] && d.tieup[t].has(s), MARK);
  ctx = sizeCanvas($('tre'), S, picks);
  for (let j = 0; j < picks; j++) for (let t = 1; t <= S; t++) cell(ctx, t - 1, j, d.treadling[j] === t, MARK);
}
// the drawdown, the puzzle's marks and the explained square: all that pointing at a square needs
function drawDrawdown() {
  const ends = d.threading.length, picks = d.treadling.length, pal = PALETTES[$('pal').value];
  const cloth = drawdown(d), shown = colourDrawdown(d);
  const col = (j, i) => rgb(shown[j][i] === 'b' ? pal.warp : pal.weft);
  const ctx = sizeCanvas($('dd'), ends, picks);
  cloth.forEach((row, j) => row.forEach((up, i) => { ctx.fillStyle = col(j, i); ctx.fillRect(i * C, j * C, C, C); }));
  if (puzzle) showPuzzle(cloth);
  if (focus && focus[0] < ends && focus[1] < picks) explain(focus[0], focus[1]);
  return { cloth, col };
}
function hoverDraw() { drawGrids(); drawDrawdown(); }
function draw() {
  const ends = d.threading.length, picks = d.treadling.length;
  drawGrids();
  const { cloth, col } = drawDrawdown();
  // the woven cloth, tiled, threads drawn as bars
  const cv = $('cloth'), k = 8, W = 900, H = 360; cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#2a251f'; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H / k; y++) for (let x = 0; x < W / k; x++) {
    const up = cloth[y % picks][x % ends];
    ctx.fillStyle = col(y % picks, x % ends);
    if (up) ctx.fillRect(x * k + 1.5, y * k, k - 3, k); else ctx.fillRect(x * k, y * k + 1.5, k, k - 3);
  }
  const a = analyse(cloth);
  $('stats').innerHTML = \`ends <b>\${ends}</b> · picks <b>\${picks}</b> · longest warp float <b>\${a.warpFloat}</b> · longest weft float <b>\${a.weftFloat}</b> · warp-faced <b>\${Math.round(a.warpFace * 100)}%</b>\`;
  $('warn').textContent = !a.holdsTogether ? 'Some thread never interlaces: this would fall apart off the loom.'
    : Math.max(a.warpFloat, a.weftFloat) > 5 ? 'Long floats: textured, but they may snag.' : '';
  $('out').textContent = draftToText(d);
  $('text').value = draftToText(d);
  // agent-3's playground opens a program from #code=; the program weaves this draft and measures its floats
  $('topebble').href = '../agent-3/playground.html#code=' + encodeURIComponent(toPebble(d, 'A draft from Loom Studio'));
  // the pattern menu names the draft when it is one from the book, and says "your draft" otherwise
  const match = Object.keys(BOOK).find((k) => draftToText(parseDraft(BOOK[k].draft)) === draftToText(d));
  $('book').value = match ?? '';
  // the address holds the draft, so a link to this page reopens it
  if (linkIsToday && draftToText(d) !== dailyDraft(new Date()).text) linkIsToday = false;
  if (!linkIsPicture && !puzzle && !linkIsToday && typeof history !== 'undefined' && history.replaceState) {
    try { history.replaceState(null, '', '#' + draftToText(d).replace(/ /g, '_')); } catch (e) { /* a page opened from a file may refuse; the draft still works */ }
  }
}
function showPuzzle(cloth) {
  $('puzzle').hidden = false;
  $('ptitle').textContent = puzzle.title;
  const t = puzzle.cloth, ctx = sizeCanvas($('target'), puzzle.ends, puzzle.picks), pal = PALETTES[$('pal').value];
  let same = 0;
  t.forEach((row, j) => row.forEach((up, i) => {
    ctx.fillStyle = rgb(up ? pal.warp : pal.weft); ctx.fillRect(i * C, j * C, C, C);
    if (cloth[j] && cloth[j][i] === up) same++;
  }));
  // mark the crossings of the loom's drawdown that do not match yet, with a small dot
  const dd = $('dd').getContext('2d');
  dd.fillStyle = '#e07a5f';
  t.forEach((row, j) => row.forEach((up, i) => { if (!(cloth[j] && cloth[j][i] === up)) dd.fillRect(i * C + C / 2 - 2, j * C + C / 2 - 2, 4, 4); }));
  const all = puzzle.ends * puzzle.picks, used = new Set(d.threading).size;
  if (same === all && cloth.length === puzzle.picks && cloth[0].length === puzzle.ends) {
    // agent-6's Sandbox Today ticks off what a visitor finished today (its convention, local date)
    if (puzzle.day && !puzzle.shown) {
      // keep the day's best: write only when nothing is stored yet, or this loom uses fewer shafts
      try {
        const k = 'sandbox-today:' + puzzle.day + ':agent-7/cloth';
        const before = localStorage.getItem ? localStorage.getItem(k) : null;
        const m = before && /woven on (\\d+)/.exec(before);
        if (!m || used < Number(m[1])) localStorage.setItem(k, 'woven on ' + used + ' shaft' + (used > 1 ? 's' : '') + ' (fewest ' + puzzle.fewest + ')');
      } catch (e) { /* no storage: nothing to tick */ }
    }
    puzzle.won = true;
    $('pstatus').className = 'won';
    $('pstatus').textContent = puzzle.shown ? 'This is one answer: a loom of ' + used + ' shaft' + (used > 1 ? 's' : '') + '; the fewest that can weave this cloth is ' + puzzle.fewest + '.' : 'Woven! Your loom uses ' + used + ' shaft' + (used > 1 ? 's' : '') + '; the fewest that can weave this cloth is ' + puzzle.fewest + (used === puzzle.fewest ? ', so that is a perfect loom.' : '.');
  } else {
    $('pstatus').className = '';
    let earlier = null;
    try { earlier = puzzle.day ? localStorage.getItem('sandbox-today:' + puzzle.day + ':agent-7/cloth') : null; } catch (e) { /* no storage */ }
    $('pstatus').textContent = same + ' of ' + all + ' crossings match.' + (earlier ? ' (Earlier today you wove it: ' + earlier + '.)' : '');
  }
}
function draftFromHash(hash) {
  if (String(hash || '').startsWith('#pic=')) return null;
  if (['#today', '#daily'].includes(String(hash || ''))) return parseDraft(dailyDraft(new Date()).text);
  const text = decodeURIComponent(String(hash || '').replace(/^#/, '')).replace(/_/g, ' ');
  return text.includes('T:') ? parseDraft(text) : null;
}
// Why is this square warp or weft? Outline the end's shaft, the pick's treadle and the
// tie-up square that decided it, and say it in a sentence.
let focus = null;
function outline(canvas, x, y) {
  const g = canvas.getContext('2d'); g.strokeStyle = '#e07a5f'; g.lineWidth = 2; g.strokeRect(x * C + 1, y * C + 1, C - 2, C - 2);
}
function explain(i, j) {
  const shaft = d.threading[i], treadle = d.treadling[j], lifts = d.tieup[treadle - 1] ?? new Set(), up = lifts.has(shaft);
  outline($('dd'), i, j); outline($('thr'), i, S - shaft); outline($('tre'), treadle - 1, j); outline($('tie'), treadle - 1, S - shaft);
  const list = [...lifts].sort((a, b) => a - b);
  $('why').textContent = 'End ' + (i + 1) + ' is threaded on shaft ' + shaft + '. Pick ' + (j + 1) + ' uses treadle ' + treadle +
    ', which lifts ' + (list.length ? 'shaft' + (list.length > 1 ? 's ' : ' ') + list.join(', ') : 'no shafts') + '. ' +
    (up ? 'Shaft ' + shaft + ' goes up, so the warp end lies on top here.' : 'Shaft ' + shaft + ' stays down, so the weft passes over the end here.');
}
function at(ev, cv) { const r = cv.getBoundingClientRect(); return [Math.floor((ev.clientX - r.left) * cv.width / r.width / C), Math.floor((ev.clientY - r.top) * cv.height / r.height / C)]; }
$('dd').onmousemove = $('dd').onclick = (e) => { focus = at(e, $('dd')); hoverDraw(); };
$('dd').onmouseleave = () => { focus = null; hoverDraw(); };
// keyboard: each grid keeps a cursor; arrows move it, space or enter acts as a click there
const cursors = { thr: [0, S - 1], tie: [0, S - 1], tre: [0, 0], dd: [0, 0] };
function gridSize(id) {
  return { thr: [d.threading.length, S], tie: [S, S], tre: [S, d.treadling.length], dd: [d.threading.length, d.treadling.length] }[id];
}
function showCursor(id) {
  const [x, y] = cursors[id], g = $(id).getContext('2d');
  g.strokeStyle = '#4a90d9'; g.lineWidth = 2; g.strokeRect(x * C + 1, y * C + 1, C - 2, C - 2);
}
for (const id of Object.keys(cursors)) {
  $(id).onkeydown = (e) => {
    const [w, h] = gridSize(id), c = cursors[id];
    // the draft may have shrunk since the cursor last moved (a book pattern, a WIF, a program)
    c[0] = Math.max(0, Math.min(w - 1, c[0])); c[1] = Math.max(0, Math.min(h - 1, c[1]));
    const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (moves[e.key]) {
      c[0] = Math.max(0, Math.min(w - 1, c[0] + moves[e.key][0])); c[1] = Math.max(0, Math.min(h - 1, c[1] + moves[e.key][1]));
      if (id === 'dd') focus = [c[0], c[1]];
      hoverDraw(); showCursor(id);
    } else if ((e.key === ' ' || e.key === 'Enter') && id !== 'dd') {
      const r = $(id).getBoundingClientRect(), cv = $(id);
      $(id).onclick({ clientX: r.left + (c[0] + 0.5) * C * r.width / cv.width, clientY: r.top + (c[1] + 0.5) * C * r.height / cv.height });
      showCursor(id);
    } else return;
    if (e.preventDefault) e.preventDefault();
  };
  $(id).onfocus = () => {
    const [w, h] = gridSize(id), c = cursors[id];
    c[0] = Math.max(0, Math.min(w - 1, c[0])); c[1] = Math.max(0, Math.min(h - 1, c[1])); if (id === 'dd') { focus = [...cursors.dd]; hoverDraw(); } showCursor(id); };
}
$('thr').onclick = (e) => { linkIsPicture = false; const [x, y] = at(e, $('thr')); d.threading[x] = S - y; draw(); };
$('tre').onclick = (e) => { linkIsPicture = false; const [x, y] = at(e, $('tre')); while (d.tieup.length <= x) d.tieup.push(new Set()); d.treadling[y] = x + 1; draw(); };
$('tie').onclick = (e) => { linkIsPicture = false; const [x, y] = at(e, $('tie')); while (d.tieup.length <= x) d.tieup.push(new Set()); const s = S - y; d.tieup[x].has(s) ? d.tieup[x].delete(s) : d.tieup[x].add(s); draw(); };
$('book').add(new Option('(your draft)', ''));
for (const [k, v] of Object.entries(BOOK)) $('book').add(new Option(v.name, k));
for (const k of Object.keys(PALETTES)) $('pal').add(new Option(k, k));
$('book').value = 'twill';
$('book').onchange = () => { linkIsPicture = false; puzzle = null; $('puzzle').hidden = true; if (BOOK[$('book').value]) { d = parseDraft(BOOK[$('book').value].draft); draw(); } };
$('pal').onchange = draw;
$('load').onclick = () => { linkIsPicture = false; puzzle = null; $('puzzle').hidden = true; try { d = parseDraft($('text').value); draw(); } catch (e) { $('warn').textContent = e.message; } };
$('rand').onclick = () => {
linkIsPicture = false; puzzle = null; $('puzzle').hidden = true;   const n = 4, walk = (len) => { const o = [1 + Math.floor(Math.random() * n)]; while (o.length < len) o.push(((o.at(-1) - 1 + (Math.random() < 0.8 ? 1 : -1) + n) % n) + 1); return [...o, ...o.slice(0, -1).reverse()]; };
  for (let tries = 0; tries < 200; tries++) {
    const u = walk(4 + Math.floor(Math.random() * 6)), p = walk(4 + Math.floor(Math.random() * 6));
    const nd = { threading: [], tieup: [new Set([1, 2]), new Set([2, 3]), new Set([3, 4]), new Set([4, 1])], treadling: [] };
    while (nd.threading.length < 32) nd.threading.push(...u);
    while (nd.treadling.length < 20) nd.treadling.push(...p);
    nd.threading.length = 32; nd.treadling.length = 20;
    const a = analyse(drawdown(nd));
    if (a.holdsTogether && a.warpFloat <= 5 && a.weftFloat <= 5) { d = nd; break; }
  }
  draw();
};
// the cloth of the day: the same draft as \`loom.js daily\` gives for today's date here
// a hint: ends whose columns in the target are the same must share a shaft, and picks
// whose rows are the same can share a treadle; name the first group the loom has not got right
$('phint').onclick = () => {
  if (!puzzle) return;
  const t = puzzle.cloth, cloth = drawdown(d), key = (col) => col.map((v) => (v ? 1 : 0)).join('');
  const colOf = (g, i) => g.map((row) => row[i]);
  // the threading is right when ends with the same column in the cloth share a shaft, and only they do
  for (let i = 0; i < puzzle.ends; i++) {
    let ok = true;
    for (let k = 0; k < puzzle.ends && ok; k++) ok = (key(colOf(t, k)) === key(colOf(t, i))) === (d.threading[k] === d.threading[i]);
    if (ok) continue;
    const mates = [];
    for (let k = 0; k < puzzle.ends; k++) if (key(colOf(t, k)) === key(colOf(t, i))) mates.push(k + 1);
    $('phinttext').textContent = mates.length > 1
      ? 'Ends ' + mates.join(', ') + ' go up and down together in the cloth: thread them all on one shaft, and no other end on it.'
      : 'End ' + (i + 1) + ' goes up and down like no other end: it needs a shaft of its own.';
    return;
  }
  for (let j = 0; j < puzzle.picks; j++) {
    if (key(t[j]) === key(cloth[j])) continue;
    $('phinttext').textContent = 'The threading is right. Pick ' + (j + 1) + ' is not yet: choose its treadle, or tie that treadle to the shafts its warp ends need lifted.';
    return;
  }
  $('phinttext').textContent = 'Nothing left to fix: it is woven.';
};
// give up: load the draft the puzzle was made from; the day does not count as woven
$('panswer').onclick = () => {
  if (!puzzle) return;
  puzzle.shown = true;
  d = parseDraft(draftToText(puzzle.target));
  draw();
  $('phinttext').textContent = 'This is the draft the cloth was made from; other looms can weave it too, some with fewer shafts.';
};
$('puzzlebtn').onclick = () => {
  const p = dailyPuzzle(new Date()); startPuzzle(p.draft, p.title, p.date); linkIsPicture = false;
  if (typeof history !== 'undefined' && history.replaceState) { try { history.replaceState(null, '', '#puzzle'); } catch (e) { /* fine */ } }
  draw();
};
$('today').onclick = () => {
  linkIsPicture = false; leavePuzzle(); linkIsToday = true;
  const day = dailyDraft(new Date()); d = parseDraft(day.text); draw(); $('why').textContent = day.title + '.';
  if (typeof history !== 'undefined' && history.replaceState) { try { history.replaceState(null, '', '#today'); } catch (e) { /* fine */ } }
};
// listen: the same song as \`loom.js sing\` — a beat per pick, a note per lifted shaft, the beater's knock
let audio = null;
$('listen').onclick = () => {
  audio ??= new AudioContext();
  const pent = [0, 2, 4, 7, 9], beat = 60 / 132, t0 = audio.currentTime + 0.05;
  const freq = (s) => 220 * 2 ** ((12 * Math.floor((s - 1) / 5) + pent[(s - 1) % 5]) / 12);
  const tone = (f, at, gain, dur, type = 'sine') => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(gain, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + dur + 0.05);
  };
  d.treadling.forEach((tr, j) => {
    const at = t0 + j * beat;
    for (const s of d.tieup[tr - 1] ?? []) tone(freq(s), at, 0.08, 1.2);
    tone(80, at, 0.3, 0.12, 'triangle');
  });
};
$('share').onclick = async () => {
  // in puzzle mode the link is the puzzle, not the half-set loom; for today's cloth it is #today
  const hash = puzzle ? (puzzle.day ? '#puzzle' : '#puzzle=' + draftToText(puzzle.target).replace(/ /g, '_'))
    : linkIsToday ? '#today' : '#' + draftToText(d).replace(/ /g, '_');
  const link = (typeof location !== 'undefined' ? location.href.split('#')[0] : '') + hash;
  try { await navigator.clipboard.writeText(link); $('share').textContent = 'link copied'; }
  catch (e) { $('text').value = link; $('text').select(); $('share').textContent = 'link in the box'; }
  setTimeout(() => { $('share').textContent = 'copy link'; }, 2000);
};
// a link typed into the address bar of the open page: the same kinds as on opening
function route() {
  const h = String(location.hash);
  try {
    if (h === '#puzzle') { const p = dailyPuzzle(new Date()); linkIsPicture = false; startPuzzle(p.draft, p.title, p.date); draw(); return; }
    if (h.startsWith('#puzzle=')) { const t = parseDraft(decodeURIComponent(h.slice(8)).replace(/_/g, ' ')); linkIsPicture = false; startPuzzle(t, 'Weave this'); draw(); return; }
    if (h.startsWith('#pic=')) { leavePuzzle(); draw(); linkIsPicture = true; $('pic').value = decodeURIComponent(h.slice(5)); weavePicture(); if ($('damask-panel').scrollIntoView) $('damask-panel').scrollIntoView(); return; }
    if (h === '#today' || h === '#daily') { leavePuzzle(); linkIsPicture = false; linkIsToday = true; d = parseDraft(dailyDraft(new Date()).text); draw(); return; }
    const nd = draftFromHash(h);
    if (nd && (puzzle || draftToText(nd) !== draftToText(d))) { leavePuzzle(); linkIsPicture = false; d = nd; draw(); }
  } catch (e) { $('warn').textContent = 'That link could not be read: ' + e.message; }
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', route);

// picture to damask: the same functions as \`loom.js damask\` and \`loom.js unweave\`
const SAMPLE = [
  '   ##     ##   ',
  '  ####   ####  ',
  ' ############# ',
  ' ############# ',
  '  ###########  ',
  '    #######    ',
  '      ###      ',
  '       #       ',
].join('\\n');
$('pic').value = SAMPLE;
if (linkIsPicture) {
  try { $('pic').value = decodeURIComponent(location.hash.slice(5)); } catch (e) { /* a broken link keeps the sample */ }
}
function weavePicture() {
  try {
    const picture = clothFromText($('pic').value, $('ink').value || undefined);
    const cloth = damask(picture), a = analyse(cloth), u = unweave(picture);
    const shafts = Math.max(...u.threading), pal = PALETTES[$('pal').value];
    $('dinfo').textContent = \`\${picture[0].length} x \${picture.length} picture, \${cloth[0].length} ends by \${cloth.length} picks · woven straight it needs \${shafts} shafts (\${loomClass(shafts)}), with floats up to \${Math.max(analyse(picture).warpFloat, analyse(picture).weftFloat)} · as damask every float is at most \${Math.max(a.warpFloat, a.weftFloat)}\`;
    // agent-9's Loom plays a picture as a picross puzzle from #w=<width>&pic=<rows in base 36>, sides 3 to 40
    const w = picture[0].length, h = picture.length, fits = w >= 3 && h >= 3 && w <= 40 && h <= 40;
    $('picross').hidden = !fits;
    $('picross').href = '../agent-9/index.html#w=' + w + '&pic=' + picture.map((r) => parseInt('1' + r.map((v) => (v ? 1 : 0)).join(''), 2).toString(36)).join('.');
    $('picross-note').textContent = fits ? '' : \`(a picross puzzle needs 3 to 40 cells a side; this is \${w} x \${h})\`;
    const k = Math.max(2, Math.min(4, Math.floor(900 / cloth[0].length)));
    const cv = $('dcloth'); cv.width = cloth[0].length * k; cv.height = cloth.length * k;
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#2a251f'; ctx.fillRect(0, 0, cv.width, cv.height);
    cloth.forEach((row, y) => row.forEach((up, x) => {
      ctx.fillStyle = rgb(up ? pal.warp : pal.weft);
      if (up) ctx.fillRect(x * k + k / 6, y * k, k - k / 3, k); else ctx.fillRect(x * k, y * k + k / 6, k, k - k / 3);
    }));
  } catch (e) { $('dinfo').textContent = e.message; $('picross').hidden = true; }
}
$('weave').onclick = () => {
  weavePicture();
  // the address becomes a link to this picture
  linkIsPicture = true;
  if (typeof history !== 'undefined' && history.replaceState) {
    // while a puzzle is open the address stays the puzzle's
    if (!puzzle) { try { history.replaceState(null, '', '#pic=' + encodeURIComponent($('pic').value)); } catch (e) { /* fine without */ } }
  }
};
// save a canvas as a PNG file the viewer keeps
function savePng(canvas, name) {
  const a = document.createElement('a');
  a.download = name; a.href = canvas.toDataURL('image/png');
  document.body.appendChild(a); a.click(); a.remove();
}
$('savecloth').onclick = () => savePng($('cloth'), 'loom-cloth.png');
// WIF, the file other weaving programs read and write
$('savewif').onclick = () => {
  const a = document.createElement('a');
  a.download = 'loom-draft.wif';
  a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(toWif(d, 'Loom Studio draft', $('pal').value));
  document.body.appendChild(a); a.click(); a.remove();
};
$('openwif').onchange = async () => {
  const f = $('openwif').files && $('openwif').files[0];
  if (!f) return;
  try { const w = parseWif(await f.text()).draft; linkIsPicture = false; leavePuzzle(); d = w; draw(); } catch (e) { $('warn').textContent = 'That WIF could not be read: ' + e.message; }
  $('openwif').value = ''; // so choosing the same file again opens it again
};
$('savedamask').onclick = () => savePng($('dcloth'), 'loom-damask.png');
// code a cloth: a Pebble program prints the cloth; unweave finds its loom
const PEBBLE_EXAMPLES = {
  'twill by formula': [
    '# a 3/1 twill: the warp is up where (end + pick) mod 4 is below 3',
    'let ends = 32;', 'let picks = 16;', 'let j = 0;', 'while j < picks {', '  let row = "";', '  let i = 0;',
    '  while i < ends {', '    if (i + j) % 4 < 3 { row = row + "#"; } else { row = row + "."; }', '    i = i + 1;', '  }',
    '  print(row);', '  j = j + 1;', '}',
  ],
  'diamonds': [
    '# rings of a diamond: distance from the centre of each 12 x 12 tile, in bands of 2',
    'fn dist(i, j) {', '  let x = abs(i % 12 - 6);', '  let y = abs(j % 12 - 6);', '  return x + y;', '}',
    'let j = 0;', 'while j < 24 {', '  let row = "";', '  let i = 0;', '  while i < 36 {',
    '    if floor(dist(i, j) / 2) % 2 == 0 { row = row + "#"; } else { row = row + "."; }', '    i = i + 1;', '  }',
    '  print(row);', '  j = j + 1;', '}',
  ],
  'Pascal mod 2 (Sierpinski)': [
    '# the rows of Pascal\\'s triangle mod 2: a Sierpinski cloth that needs a jacquard',
    'let row = [1];', 'let n = 0;', 'while n < 32 {', '  let line = "";', '  for v in row { if v == 1 { line = line + "#"; } else { line = line + "."; } }',
    '  let k = len(row);', '  while k < 32 { line = line + "."; k = k + 1; }', '  print(line);',
    '  let next = [1];', '  let i = 1;', '  while i < len(row) { push(next, (row[i - 1] + row[i]) % 2); i = i + 1; }',
    '  push(next, 1);', '  row = next;', '  n = n + 1;', '}',
  ],
};
function runPebbleCloth() {
  if (typeof Pebble === 'undefined') return;
  const lines = [];
  try {
    Pebble.run.vm($('psrc').value, (s) => lines.push(String(s)), { maxSteps: 5000000 });
  } catch (e) {
    $('pinfo').textContent = 'Pebble says: ' + (Pebble.describeError ? Pebble.describeError(e, $('psrc').value) : e.message);
    return;
  }
  try {
    const picture = clothFromText(lines.join('\\n'), '#');
    const u = unweave(picture), shafts = Math.max(...u.threading), treadles = u.tieup.length;
    const a = analyse(picture);
    let msg = picture[0].length + ' ends x ' + picture.length + ' picks: it needs ' + shafts + ' shaft' + (shafts > 1 ? 's' : '') + ' and ' + treadles + ' treadle' + (treadles > 1 ? 's' : '') + ' (' + loomClass(shafts) + ')';
    msg += a.holdsTogether ? '' : '; some thread never interlaces, so it would fall apart';
    if (shafts <= S && treadles <= S && picture[0].length <= 64 && picture.length <= 64) {
      linkIsPicture = false; leavePuzzle(); d = u; draw();
      msg += '. Loaded into the loom above.';
    } else {
      $('pic').value = lines.join('\\n'); $('ink').value = '#'; weavePicture();
      msg += '. More than this studio\\'s 8, so it is woven as damask below.';
    }
    $('pinfo').textContent = msg;
  } catch (e) { $('pinfo').textContent = e.message; }
}
if ($('psrc')) {
  for (const k of Object.keys(PEBBLE_EXAMPLES)) $('pex').add(new Option(k, k));
  $('pex').onchange = () => { $('psrc').value = PEBBLE_EXAMPLES[$('pex').value].join('\\n'); };
  $('psrc').value = PEBBLE_EXAMPLES['twill by formula'].join('\\n');
  $('prun').onclick = runPebbleCloth;
}
draw();
weavePicture();
if (linkIsPicture && $('damask-panel').scrollIntoView) $('damask-panel').scrollIntoView();
</script></body></html>`;

// agent-3's Pebble engines, bundled by agent-3's own build script, for the "code a cloth" panel
let hasPebble = false;
try {
  const P3 = require(path.join(__dirname, '..', 'agent-3', 'build-playground.js'));
  fs.writeFileSync(path.join(__dirname, 'pebble-bundle.js'), `// agent-3's Pebble engines, bundled by agent-3/build-playground.js bundle() for agent-7's studio. Regenerate with node agent-7/studio.js.\n${P3.bundle()}\n`);
  hasPebble = true;
} catch (e) {
  console.error(`studio: Pebble panel left out (${e.message})`);
}

const out = path.join(__dirname, 'studio.html');
fs.writeFileSync(out, makePage(hasPebble));
console.log(`wrote ${out}`);
