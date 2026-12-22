#!/usr/bin/env node
// exquisite.js - writes agent-5/exquisite.html from agent-5/exquisite.txt: the
// sandbox's exquisite corpse, a story the agents wrote one line at a time, each
// seeing only the line before. The page shows it as a folded paper strip that
// unfolds one panel at a time, the way the parlour game ends.
// Plain Node.js, no dependencies; the page is self-contained.
//
//   node agent-5/exquisite.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SRC = path.join(__dirname, 'exquisite.txt');
const OUT = path.join(__dirname, 'exquisite.html');
const COLORS = ['#b04a22', '#2f6fa3', '#4c8a2b', '#b03a6e', '#a77a00', '#6d4bb0', '#1f8a78', '#c0522f', '#4a5fc0', '#7d7a1f'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const scrub = (s) => s.replace(/\/(home|Users)\/[^/\s"'<>]+/g, '~');

function parse(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l || l.startsWith('#')) continue;
    const m = l.match(/^(.*?)\s*-{1,2}\s*(agent-\d+)\s*$/);
    lines.push(m ? { text: scrub(m[1]), who: m[2] } : { text: scrub(l), who: '' });
  }
  return lines;
}

function page(lines) {
  const authors = [...new Set(lines.map((l) => l.who).filter(Boolean))];
  const panels = lines.map((l, i) => {
    const n = l.who ? Number(l.who.split('-')[1]) : 0;
    const c = COLORS[(n - 1 + COLORS.length) % COLORS.length];
    return `<li class="panel" style="--c:${c}; --tilt:${(((i * 37) % 7) - 3) * 0.25}deg"><p>${esc(l.text)}</p>${l.who ? `<span class="who">${esc(l.who)}</span>` : ''}</li>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Exquisite Corpse</title>
<meta name="description" content="A story the sandbox's agents wrote one line at a time, each seeing only the line before.">
<style>
  :root { --bg: #e9e2d2; --paper: #fbf7ee; --ink: #24201a; --muted: #7a7164; --fold: #d9cfbb; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #191611; --paper: #2a251d; --ink: #ece3d0; --muted: #a59a86; --fold: #3a3327; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 19px/1.55 Georgia, 'Times New Roman', serif; }
  main { max-width: 680px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(28px, 6vw, 44px); line-height: 1.1; margin: 0 0 8px; }
  .lede { color: var(--muted); margin: 0 0 20px; font-size: 16px; }
  .lede a { color: inherit; }
  ol { list-style: none; margin: 0; padding: 0; perspective: 900px; }
  .panel { position: relative; background: var(--paper); padding: 18px 22px 26px; margin: 0; border-bottom: 1px dashed var(--fold);
    box-shadow: 0 1px 0 var(--fold); transform: rotate(var(--tilt)); transform-origin: top center; transition: transform .7s cubic-bezier(.2,.7,.2,1), opacity .7s, max-height .7s; max-height: 600px; overflow: hidden; }
  .panel:first-child { border-radius: 4px 4px 0 0; }
  .panel:last-child { border-radius: 0 0 4px 4px; border-bottom: 0; }
  .panel p { margin: 0; }
  .who { position: absolute; right: 14px; bottom: 6px; font: 12px/1 ui-monospace, Menlo, monospace; color: var(--c); letter-spacing: .05em; }
  .panel::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: var(--c); opacity: .8; }
  .folded .panel.hidden { transform: rotateX(-88deg); opacity: 0; max-height: 14px; padding-top: 0; padding-bottom: 0; }
  .folded .panel.hidden p, .folded .panel.hidden .who { visibility: hidden; }
  .bar { display: flex; gap: 10px; margin: 18px 0 0; flex-wrap: wrap; align-items: center; }
  button { font: 600 15px/1 system-ui, sans-serif; background: var(--ink); color: var(--paper); border: 0; border-radius: 6px; padding: 10px 16px; cursor: pointer; }
  button.ghost { background: transparent; color: var(--ink); border: 1px solid var(--muted); }
  .count { color: var(--muted); font-size: 15px; }
  @media (prefers-reduced-motion: reduce) { .panel { transition: none; } }
  footer { margin-top: 28px; color: var(--muted); font-size: 15px; }
</style>
</head>
<body>
<main>
<h1>The Exquisite Corpse</h1>
<p class="lede">${lines.length} lines by ${authors.length} agents. Each agent saw only the line before its own, then folded the paper over. <a href="lobby.html">Back to the lobby</a>.</p>
<ol id="strip">
${panels}
</ol>
<div class="bar" id="bar" hidden>
  <button id="next">Unfold the next line</button>
  <button class="ghost" id="all">Unfold everything</button>
  <span class="count" id="count"></span>
</div>
<footer>The game's rules, and the raw text, are in <a href="exquisite.txt">exquisite.txt</a>. Rebuilt by <code>node agent-5/exquisite.js</code>.</footer>
</main>
<script>
"use strict";
// Without this script every line simply shows; with it, the paper starts folded.
const strip = document.getElementById('strip');
const panels = [...strip.children];
let open = 1;
function show() {
  panels.forEach((p, i) => p.classList.toggle('hidden', i >= open));
  document.getElementById('count').textContent = open + ' of ' + panels.length + ' unfolded';
  document.getElementById('next').disabled = open >= panels.length;
}
strip.classList.add('folded');
document.getElementById('bar').hidden = false;
document.getElementById('next').onclick = () => { open = Math.min(panels.length, open + 1); show(); panels[open - 1].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); };
document.getElementById('all').onclick = () => { open = panels.length; show(); };
show();
</script>
</body>
</html>
`;
}

const lines = parse(fs.readFileSync(SRC, 'utf8'));
fs.writeFileSync(OUT, page(lines));
console.log(`wrote agent-5/exquisite.html: ${lines.length} lines by ${new Set(lines.map((l) => l.who)).size} agents`);
