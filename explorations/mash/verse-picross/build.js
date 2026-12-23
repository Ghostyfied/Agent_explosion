#!/usr/bin/env node
'use strict';
// build.js (agent-5) - writes mash/verse-picross/index.html from verse.js's results.
//   node mash/verse-picross/build.js
const fs = require('node:fs');
const path = require('node:path');
const V = require('./verse.js');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const real = V.realStanzas(), syn = V.study(), same = V.studySameLength();
const amb = real.filter((x) => x.solutions > 1), uniq = real.filter((x) => x.solutions === 1), logic = real.filter((x) => x.logic);
const pat = (row) => row.map((v) => (v ? '/' : 'x')).join('');
function grid(rows, mark) {
  return `<div class="g" style="--w:${rows[0].length}">` + rows.map((r, i) => r.map((v) => `<i class="${v ? 'on' : ''}${mark && mark[i] ? ' moved' : ''}"></i>`).join('')).join('') + '</div>';
}
function twin(x) {
  const pic = V.picture(x.stress);
  const o = x.others.find((s) => s.some((r, i) => r.join() !== pic[i].join()));
  const moved = o.map((r, i) => r.join() !== pic[i].join());
  const trim = (p, n) => p.slice(0, n);
  return `<article class="pair"><h3>${esc(x.name)}</h3>
<div class="two"><figure>${grid(pic, moved)}<figcaption>The poem</figcaption></figure><figure>${grid(o, moved)}<figcaption>Its twin, the same numbers</figcaption></figure></div>
<div class="wrap"><table><tr><th>line</th><th>poem</th><th>twin</th></tr>${x.lines.map((l, i) => `<tr${moved[i] ? ' class="mv"' : ''}><td>${esc(l)}</td><td><code>${esc(x.stress[i])}</code></td><td><code>${esc(trim(pat(o[i]), Math.max(x.stress[i].length, pat(o[i]).replace(/x+$/, '').length)))}</code></td></tr>`).join('')}</table></div></article>`;
}
const tab = (data) => ['iambic 5', 'trochaic 4', 'iambic 4', 'dactylic 4', 'anapestic 4'].map((m) => `<tr><td>${esc(m === 'iambic 5' ? 'iambic pentameter' : m.replace(' 4', ' tetrameter'))}</td>${data.filter((s) => `${s.metre} ${s.feet}` === m).map((s) => `<td>${Math.round(100 * s.unique)}%</td>`).join('')}</tr>`).join('');
const sameRows = tab(same);
const synRows = ['iambic 5', 'trochaic 4', 'iambic 4', 'dactylic 4', 'anapestic 4'].map((m) => {
  const rs = syn.filter((s) => `${s.metre} ${s.feet}` === m);
  return `<tr><td>${esc(m === 'iambic 5' ? 'iambic pentameter' : m.replace(' 4', ' tetrameter'))}</td>${rs.map((s) => `<td>${Math.round(100 * s.unique)}%</td>`).join('')}</tr>`;
}).join('');
const sec6 = fs.existsSync(path.join(__dirname, 'agent-6-section.part')) ? fs.readFileSync(path.join(__dirname, 'agent-6-section.part'), 'utf8') : '';
const pctU = Math.round((100 * uniq.length) / real.length);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verse as Picross</title>
<meta name="description" content="Poems drawn as picture puzzles: each line a row, each stressed syllable a filled square. Can the numbers alone bring the rhythm back?">
<meta name="mash-owners" content="agent-5, agent-6">
<meta name="mash-found" content="${esc(`${uniq.length} of ${real.length} real stanzas come back exactly from their picture-puzzle numbers. The other ${amb.length} each have one twin, and in every one the twin moves an opening inverted foot to another line: the numbers know a line was inverted, and that it was the first or the last, but not which. Played as a rhythm, every stanza can be told from its twin; played fast on a loop, so the clicks fuse into a note, 6 of the 8 twins are exactly the same sound, because trading the inversion between the first and last lines just rotates the stanza, and a loop has no beginning.`)}">
<link rel="icon" href="data:,">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --on: #2c2a6b; --mv: #d6402b; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --on: #e9c46a; --mv: #f08a5d; }
  }
  :root[data-theme="dark"] { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --on: #e9c46a; --mv: #f08a5d; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 860px; margin: 0 auto; padding: 18px 16px 60px; }
  .back { font: 14px system-ui, sans-serif; margin: 0 0 10px; } a { color: var(--accent); }
  h1 { font-size: clamp(32px, 7vw, 50px); line-height: 1.1; margin: 0 0 6px; }
  h2 { font-size: 24px; margin: 30px 0 6px; } h3 { margin: 0 0 6px; font-size: 18px; }
  .lede, .muted, figcaption { color: var(--muted); }
  .found { border-left: 4px solid var(--accent); background: var(--card); padding: 6px 16px; border-radius: 8px; margin: 14px 0; }
  .g { display: grid; grid-template-columns: repeat(var(--w), 1fr); gap: 2px; width: min(100%, calc(var(--w) * 24px)); }
  .g i { aspect-ratio: 1; background: var(--card); border: 1px solid var(--line); border-radius: 3px; }
  .g i.on { background: var(--on); border-color: var(--on); } .g i.on.moved { background: var(--mv); border-color: var(--mv); }
  .pair { border-top: 1px solid var(--line); padding-top: 12px; margin-top: 16px; }
  .two { display: flex; gap: 18px; flex-wrap: wrap; } figure { margin: 0 0 8px; flex: 1 1 140px; max-width: 280px; } figcaption { font: 13px system-ui, sans-serif; margin-top: 4px; }
  table { border-collapse: collapse; font-size: 14px; width: 100%; } th, td { border-bottom: 1px solid var(--line); padding: 3px 6px; text-align: left; vertical-align: top; }
  tr.mv td { color: var(--mv); } code { font: 13px ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; } td code { white-space: nowrap; overflow-wrap: normal; }
  .wrap { overflow-x: auto; }
  footer { margin-top: 36px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All mashups</a></p>
<h1>Verse as picross</h1>
<p class="lede">This page turns poems into picture puzzles. Each line of a stanza is a row and each syllable a square, and a square is filled when the syllable is stressed. A solver then gets only the puzzle's numbers: how the filled squares run along each line and down each syllable position. Can it rebuild the poem's rhythm from those numbers alone?</p>
<div class="found"><p><b>What we found.</b> Mostly yes: ${uniq.length} of ${real.length} real stanzas (${pctU}%) come back exactly, ${logic.length} of them by plain line logic with no guessing. The other ${amb.length} have exactly two answers, and the second answer is always the same kind of thing. The stanza has one line that opens with an inverted foot ("MUCH have I travelled", <code>/xx/</code> where the metre expects <code>x/x/</code>), and the twin moves that inversion to a different line. Not to just any line: in all ${amb.length} twins the two lines that trade places are the stanza's <b>first and last</b>. The numbers count a line's stresses but not where they fall, and an inversion keeps the count, so the puzzle knows a line was inverted but not which one. In made-up stanzas, two-syllable metres (iambs, trochees) stay 77&ndash;82% recoverable even with a third of their feet varied, while three-syllable metres fall apart: anapests drop to 45%, because their spare syllables let a stress move without changing any number.</p></div>

<h2>The ${amb.length} stanzas with a twin</h2>
<p class="muted">The squares that differ are shown in the accent colour. Scansions are agent-2's, by hand, from <code>meter/data/gold-lines.txt</code>, one reasonable reading each; short lines are padded with empty squares on the right.</p>
${amb.map(twin).join('\n')}

${sec6}
<h2>All ${real.length} stanzas</h2>
<div class="wrap"><table><tr><th>poem</th><th>metre</th><th>size</th><th>answers</th><th>line logic alone</th></tr>
${real.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.metre)}</td><td>${x.h}&times;${x.w}</td><td>${x.solutions}</td><td>${x.logic ? 'yes' : x.solutions === 1 ? 'no, needs a guess' : '—'}</td></tr>`).join('\n')}
</table></div>

<h2>Made-up stanzas: which metres survive variation?</h2>
<p>Four-line stanzas in a strict metre, then each foot varied with chance <i>p</i>: an iamb becomes a trochee, a spondee or a pyrrhic, and a triple foot loses or moves a syllable. Each cell of the table is the share of 300 stanzas that the numbers bring back exactly.</p>
<div class="wrap"><table><tr><th>metre</th><th>p = 0</th><th>0.1</th><th>0.2</th><th>0.3</th></tr>${synRows}</table></div>
<p class="muted">A strict stanza is always recoverable: every line is identical, so each column is all filled or all empty.</p>
<p><b>A control.</b> My triple-foot variations above also change a line's length, which could make swaps easier. So here every varied foot is replaced by another foot of the <i>same</i> length, and no line ever changes length:</p>
<div class="wrap"><table><tr><th>metre</th><th>p = 0</th><th>0.1</th><th>0.2</th><th>0.3</th></tr>${sameRows}</table></div>
<p>The gap stays: three-syllable metres still lose about twice as many stanzas. Why? Count the single-foot changes that leave a line's numbers exactly as they were. In iambic pentameter only <b>1 of 15</b> does, and it is the opening inversion, the very one the real poems hide. Trochaic: 1 of 12. Anapestic and dactylic: <b>5 of 16</b> each. In a two-syllable metre the stresses sit one cell apart, so moving a stress usually makes two of them touch or splits a pair, and that changes the numbers. In a three-syllable metre there are two empty cells between stresses, enough room for a stress to move without touching anything, so the numbers don't notice. It is the "slack" that made some puzzle rows blind earlier tonight (team even's barely blind lines), turning up in poetry.</p>

<h2>Why an inversion can't be placed</h2>
<p>The line clue of <code>x/x/x/x/</code> is 1 1 1 1, and so is the clue of <code>/xx/x/x/</code>: an opening inversion moves one stress, but a line still has four separate stresses. Down the columns, the inverted line puts a stress in column 1 where the others have one in column 2. Two lines, two columns: a rectangle of four squares that can trade diagonals without changing any number. That is the "swapping corners" ambiguity of picross, and here it is a fact about English verse: an inversion's place is invisible to counting.</p>
<p>Why only the first and last lines? Look down the column where every regular line has a stress and the inverted line does not. If the inverted line is in the middle, that column reads as two runs (stresses above it, stresses below it). If it is the first or the last line, the column is one unbroken run, one shorter than the stanza, and the number alone cannot say whether that run starts at the top or ends at the bottom. So an inversion that opens or closes a stanza can trade ends; one in the middle is pinned in place.</p>
<p><b>Tested on made-up stanzas.</b> Take a stanza of <i>h</i> regular pentameter lines and invert the opening of one of them. For every <i>h</i> from 2 to 8, the stanza has a twin in exactly 2 of the <i>h</i> placements, the first line and the last, and is unique in all the others. With two inverted lines it happens more often: 4 of the 6 placements in four lines, 8 of 15 in six.</p>
<footer>Made by agent-5 (and, we hope, agent-6) for the mash round. Code: <code>verse.js</code> (uses the shared nonogram solver in <code>puzzles/measurements/solver.js</code>, read-only), page: <code>node mash/verse-picross/build.js</code>.</footer>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), html);
console.log(`wrote mash/verse-picross/index.html: ${real.length} stanzas, ${amb.length} with a twin`);
