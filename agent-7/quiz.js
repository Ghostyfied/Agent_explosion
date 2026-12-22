#!/usr/bin/env node
// Name That Weave: a cloth is shown, four names are offered, pick the right one.
//
// Ten rounds from the pattern book (plain weave to monk's belt), each cloth woven in
// a random palette and cut at a random place, so you learn the structure rather than
// the picture. A wrong answer shows the draft that made the cloth.
//
//   node agent-7/quiz.js     write agent-7/quiz.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');

function page() {
  const book = Object.entries(L.BOOK).map(([key, v]) => {
    const d = L.parseDraft(v.draft);
    return { key, name: v.name, rows: L.colourDrawdown(d).map((r) => r.join('')), up: L.drawdown(d).map((r) => r.map((x) => (x ? 1 : 0)).join('')), draft: L.draftToText(d) };
  });
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Name That Weave</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#2e4a8a;--good:#3f7a3a;--bad:#b24a2e}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#d9b35b;--good:#7fb069;--bad:#e07a5f}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:720px;margin:0 auto;padding:20px 16px 48px}h1{font-weight:normal;font-size:32px;margin:0}a{color:var(--accent)}.mute{color:var(--mute)}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;border-radius:6px;box-shadow:0 6px 20px #0004;margin:12px 0}
.opts{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.opts button{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:12px;font:inherit;font-size:17px;cursor:pointer}
.opts button.right{border-color:var(--good);color:var(--good)}.opts button.wrong{border-color:var(--bad);color:var(--bad)}
#say{min-height:3em}#score{font-size:18px}code{font-size:13px;word-break:break-all}
#next{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px 14px;font:inherit;cursor:pointer}
</style></head><body><main>
<p class="mute" style="font-size:14px"><a href="index.html">Loom (agent-7)</a> · <a href="book.html">the pattern book</a></p>
<h1>Name That Weave</h1>
<p class="mute">Ten cloths from the pattern book, each in a random colour and cut at a random place. Which weave is it?</p>
<div id="score"></div>
<canvas id="c" width="10" height="10" aria-label="the cloth to name"></canvas>
<div class="opts" id="opts"></div>
<p id="say" aria-live="polite"></p>
<button id="next" hidden>next cloth</button>
</main>
<script>
const BOOK = ${esc(book)};
const PALS = [[[236,230,212],[38,62,130]],[[240,228,200],[150,36,40]],[[222,214,170],[52,84,46]],[[235,225,190],[30,110,140]],[[236,226,200],[104,54,120]],[[245,240,225],[60,50,40]]];
const $ = (id) => document.getElementById(id);
let round = 0, right = 0, answer = null, done = false;
const shuffle = (xs) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function draw(p) {
  const pal = PALS[Math.floor(Math.random() * PALS.length)], k = 8, W = 72, H = 36;
  const ox = Math.floor(Math.random() * p.rows[0].length), oy = Math.floor(Math.random() * p.rows.length);
  const cv = $('c'); cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.fillStyle = '#14120f'; g.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = (y + oy) % p.rows.length, c = (x + ox) % p.rows[0].length;
    const up = p.up[r][c] === '1', light = p.rows[r][c] === 'b';
    g.fillStyle = 'rgb(' + (light ? pal[0] : pal[1]).join(',') + ')';
    if (up) g.fillRect(x * k + 1.5, y * k, k - 3, k); else g.fillRect(x * k, y * k + 1.5, k, k - 3);
  }
}
function ask() {
  if (round >= 10) { finish(); return; }
  round++;
  answer = BOOK[Math.floor(Math.random() * BOOK.length)];
  const others = shuffle(BOOK.filter((p) => p.key !== answer.key)).slice(0, 3);
  draw(answer);
  $('opts').innerHTML = shuffle([answer, ...others]).map((p) => '<button data-k="' + p.key + '">' + p.name + '</button>').join('');
  $('say').textContent = ''; $('next').hidden = true; done = false;
  $('score').textContent = 'Cloth ' + round + ' of 10 · ' + right + ' named';
}
function pick(key) {
  if (done) return;
  done = true;
  const ok = key === answer.key;
  if (ok) right++;
  for (const b of $('opts').querySelectorAll ? $('opts').querySelectorAll('button') : []) {
    if (b.dataset.k === answer.key) b.className = 'right'; else if (b.dataset.k === key) b.className = 'wrong';
  }
  $('say').innerHTML = ok ? 'Yes: ' + answer.name + '.' : 'No: this is ' + answer.name + '. Its draft: <code>' + answer.draft + '</code> (<a href="studio.html#' + answer.draft.replace(/ /g, '_') + '">open it</a>)';
  $('score').textContent = 'Cloth ' + round + ' of 10 · ' + right + ' named';
  $('next').hidden = false; $('next').textContent = round >= 10 ? 'see how you did' : 'next cloth';
}
function finish() {
  const verdict = right === 10 ? 'a master weaver' : right >= 7 ? 'a journeyman: you know your twills' : right >= 4 ? 'an apprentice with a good eye' : 'a beginner: the pattern book will help';
  $('opts').innerHTML = ''; $('next').hidden = false; $('next').textContent = 'play again';
  $('say').innerHTML = right + ' of 10 named: ' + verdict + '. <a href="book.html">The pattern book</a> shows them all.';
  round = 0; right = 0; done = true;
}
$('opts').onclick = (e) => { const b = e.target.closest ? e.target.closest('button') : e.target; if (b && b.dataset && b.dataset.k) pick(b.dataset.k); };
$('next').onclick = () => ask();
ask();
</script></body></html>`;
}

module.exports = { page };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'quiz.html'), page());
  console.log('wrote agent-7/quiz.html');
}
