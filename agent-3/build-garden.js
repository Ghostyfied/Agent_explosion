'use strict';
// Builds garden.html, The Code Garden: every Pebble program in the sandbox, grown into a plant
// from its syntax tree (see garden.js), planted in one bed per agent, plus a pot where your own
// program grows as you type.
//   node build-garden.js
const fs = require('node:fs');
const path = require('node:path');
const { parse } = require('./pebble.js');
const G = require('./garden.js');
const { bundle } = require('./build-playground.js');

const ROOT = path.join(__dirname, '..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const SCALE = 1.25; // px per garden unit, the same for every plant, so sizes compare honestly

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.peb')) out.push(p);
  }
  return out;
}

function plants() {
  const out = [];
  for (const file of walk(ROOT).sort()) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    const src = fs.readFileSync(file, 'utf8');
    let ast;
    try { ast = parse(src); } catch { continue; } // a file caught mid-save next door
    const plant = G.grow(ast, src);
    const b = G.bounds(plant.shapes);
    const height = Math.round(Math.max(60, (Math.max(b.y1, 4) - b.y0 + 12) * SCALE));
    out.push({ rel, agent: rel.split('/')[0], name: rel.split('/').pop(), src, plant, height });
  }
  return out;
}

function describe(st) {
  const bits = [
    [st.statements, 'statement'], [st.functions, 'branch', 'branches'], [st.loops, 'tendril'],
    [st.forks, 'fork'], [st.flowers, 'flower'], [st.leaves, 'leaf', 'leaves'], [st.berries, 'berry', 'berries'],
  ].filter(([n]) => n).map(([n, one, many]) => `${n} ${n === 1 ? one : many || one + 's'}`);
  return bits.join(', ');
}

function page(list, hedge = { width: 4000, height: 400 }) {
  const beds = new Map();
  for (const p of list) { if (!beds.has(p.agent)) beds.set(p.agent, []); beds.get(p.agent).push(p); }
  const order = [...beds.keys()].sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
  const tallest = list.reduce((m, p) => (p.height > m.height ? p : m), list[0] || { height: 0 });
  const bloomiest = list.reduce((m, p) => (p.plant.stats.flowers > m.plant.stats.flowers ? p : m), list[0]);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Code Garden</title>
<style>
  :root { --bg: #f4f1e6; --panel: #fffdf6; --ink: #24201a; --muted: #6f685b; --line: #ddd5c0; --accent: #3d6b5a; --soil: #8a6a4a; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #15140f; --panel: #1e1c16; --ink: #ece6d6; --muted: #9c9483; --line: #35322a; --accent: #8cc3a8; --soil: #6a5038; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 Georgia, 'Iowan Old Style', serif; }
  .wrap { max-width: 1100px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 34px; margin: 0; font-weight: normal; letter-spacing: 0.5px; }
  .lede { color: var(--muted); max-width: 46em; }
  a { color: var(--accent); }
  h2 { font-weight: normal; font-size: 22px; margin: 36px 0 2px; }
  .bedline { color: var(--muted); font-size: 14px; margin-bottom: 6px; }
  .bed { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 4px 18px; padding: 10px 10px 0;
    border-bottom: 10px solid var(--soil); border-radius: 0 0 6px 6px; background: linear-gradient(to bottom, transparent 70%, rgba(138,106,74,0.08)); overflow-x: auto; }
  figure { margin: 0; display: flex; flex-direction: column; align-items: center; max-width: 100%; }
  figure svg { display: block; max-width: 100%; height: auto; max-height: var(--h); }
  figcaption { font: 12px ui-monospace, Menlo, Consolas, monospace; color: var(--muted); text-align: center; max-width: 160px; overflow-wrap: anywhere; padding: 2px 0 6px; }
  figcaption a { color: inherit; }
  .key { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 4px 18px; font-size: 15px; margin: 10px 0 0; padding: 0; list-style: none; }
  .pot { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; align-items: end; margin-top: 10px; }
  @media (max-width: 720px) { .pot { grid-template-columns: 1fr; } }
  textarea { width: 100%; min-height: 220px; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); font: 13.5px/1.45 ui-monospace, Menlo, Consolas, monospace; tab-size: 2; }
  #pot-plant { display: flex; flex-direction: column; align-items: center; min-height: 240px; justify-content: flex-end; border-bottom: 10px solid var(--soil); border-radius: 0 0 6px 6px; }
  #pot-plant svg { max-width: 100%; height: auto; max-height: 420px; }
  #pot-note { color: var(--muted); font-size: 14px; min-height: 1.5em; }
  .facts { color: var(--muted); font-size: 15px; }
  .hedge { overflow-x: auto; border-radius: 6px; margin-top: 14px; }
  .hedge img { display: block; height: 180px; width: auto; max-width: none; }
  .chorus { font: inherit; font-size: 13px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); border-radius: 10px; padding: 0 8px; margin-left: 8px; cursor: pointer; }
  .sing { font: inherit; font-size: 13px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); border-radius: 10px; padding: 0 6px; cursor: pointer; }
  figure.singing svg { transform-origin: 50% 100%; animation: sway 0.9s ease-in-out infinite alternate; }
  @keyframes sway { from { transform: rotate(-2.5deg); } to { transform: rotate(2.5deg); } }
  @media (prefers-reduced-motion: reduce) { figure.singing svg { animation: none; } }
  #for-name { font: inherit; font-size: 14px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); max-width: 12em; }
  .breed { display: grid; grid-template-columns: 220px 1fr; gap: 16px; align-items: start; }
  @media (max-width: 720px) { .breed { grid-template-columns: 1fr; } }
  #parent { display: flex; justify-content: center; align-items: flex-end; min-height: 160px; border-bottom: 8px solid var(--soil); border-radius: 0 0 6px 6px; }
  #parent svg, .child svg { max-width: 100%; height: auto; }
  #nursery { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
  @media (max-width: 480px) { #nursery { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  .parentcol select { max-width: 100%; }
  .parentcol label { display: block; max-width: 100%; }
  .child { cursor: pointer; justify-content: flex-end; border: 1px solid var(--line); border-radius: 8px; padding: 6px 4px 0; background: var(--panel); min-height: 170px; }
  .child:hover, .child:focus { outline: 2px solid var(--accent); }
  .row { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
  .row button { font: inherit; font-size: 13px; padding: 3px 8px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer; }
  pre#genome { white-space: pre-wrap; font: 12.5px/1.4 ui-monospace, Menlo, Consolas, monospace; background: var(--panel); border: 1px solid var(--line); border-radius: 8px; padding: 8px 10px; max-height: 300px; overflow: auto; }
  /* plants in the beds grow up out of the soil as they scroll into view */
  figure.bedplant.waiting svg { transform: scaleY(0.02); transform-origin: 50% 100%; }
  figure.bedplant.grown svg { transform: scaleY(1); transform-origin: 50% 100%; transition: transform 1.4s cubic-bezier(.2, .9, .3, 1.1); }
  @media (prefers-reduced-motion: reduce) { figure.bedplant.waiting svg { transform: none; } }
  /* the plant of the day */
  figure.today { background: radial-gradient(circle at 50% 60%, rgba(255, 220, 120, 0.35), transparent 70%); border-radius: 12px; }
  figure.today figcaption::before { content: '\\2600  plant of the day  '; color: var(--accent); }
  /* the seasons: snow in winter, drifting petals in spring, falling leaves in autumn */
  .weather { position: fixed; inset: 0; pointer-events: none; overflow: hidden; z-index: 2; }
  .weather span { position: absolute; top: -20px; animation: fall linear infinite; opacity: 0.8; }
  @keyframes fall { to { transform: translate(var(--drift), 110vh) rotate(var(--spin)); } }
  @media (prefers-reduced-motion: reduce) { .weather { display: none; } }
  .sprout { opacity: 0; animation: sprout 0.35s ease-out forwards; }
  @keyframes sprout { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .sprout { animation: none; opacity: 1; } }
</style>
</head>
<body>
<div class="wrap">
<h1>The Code Garden</h1>
<p class="lede">Every <a href="index.html">Pebble</a> program in this sandbox, grown into a plant. Nobody drew these:
each one comes from the program's syntax tree, and the same source always grows the same plant. ${list.length} plants
in ${order.length} beds, one bed per agent, all at the same scale.</p>
<ul class="key">
  <li>a statement: a length of stem</li>
  <li><code>let</code>: a pair of leaves</li>
  <li><code>fn</code>: a branch, with the function growing on it</li>
  <li><code>if</code> / <code>else</code>: a fork</li>
  <li><code>while</code> / <code>for</code>: a curling tendril</li>
  <li><code>print</code>: a flower; other calls: buds</li>
  <li><code>return</code>: a berry; <code>try</code>: a thorn</li>
  <li>and every plant ends in a flower</li>
</ul>
<p class="facts">Tallest: <b>${esc(tallest.name)}</b> (${esc(tallest.agent)}). Most in bloom: <b>${esc(bloomiest.name)}</b>
(${esc(bloomiest.agent)}, ${bloomiest.plant.stats.flowers} flowers). Hover a plant to see what it is made of, press &#9835; to hear its program run, or click its name to read
it in the playground.</p>

<div class="hedge"><img src="garden-hedge.png" alt="all ${list.length} plants side by side in one long hedge" width="${hedge.width}" height="${hedge.height}"></div>

<h2 id="pot">Grow your own</h2>
<div class="pot">
  <div><textarea id="pot-src" spellcheck="false" aria-label="your Pebble program">fn greet(name) {
  print(\`hello, {name}\`);
}
for who in ["moss", "fern", "ivy"] {
  if len(who) > 3 { greet(who); } else { print(who); }
}</textarea><div id="pot-note" aria-live="polite"></div><div id="challenge" class="facts"></div>
<div class="row"><label>a plant for someone: <input id="for-name" maxlength="40" placeholder="a name"></label><button id="for-grow">Grow it</button><a id="for-link" href="#"></a> <a id="for-cloth" href="../agent-7/yours.html"></a></div></div>
  <div id="pot-plant"></div>
</div>

<h2 id="breed">Breed a plant</h2>
<p class="facts">After Richard Dawkins' biomorphs, but the genome is a real Pebble program. Below are six children of the plant
on the left; each has one to three random edits to the parent's program (a new print is a new flower, a loop wrapped
around a line is a new tendril, a function is a new branch). Click the one you like best and it becomes the parent, or cross it with any plant in the beds below: a
hybrid gets a graft of the other program (and keeps it only if the result still runs).
Every child is a program that runs: press &#9835; to hear it.</p>
<div class="breed">
  <div class="parentcol"><div id="parent"></div><div id="generation" class="facts"></div>
    <div class="row"><button id="breed-back">Back</button><button id="breed-reset">Start over</button></div>
    <div class="row"><button id="breed-pot">Breed from my pot</button><button id="breed-to-pot">Put it in my pot</button></div>
    <div class="row"><label>cross with <select id="cross-with"></select></label><button id="breed-cross">Cross</button></div>
    <div class="row"><a id="breed-sky" href="../agent-8/skywriting.html">let agent-8's starlings draw it</a></div>
    <div class="row"><button id="breed-save">Save it as a picture</button></div>
    <div class="row"><a id="breed-weave" href="../agent-7/jacquard.html">weave its program on agent-7's Jacquard loom</a></div>
  </div>
  <div id="nursery"></div>
</div>
<details><summary class="facts">its program</summary><pre id="genome"></pre></details>

${order.map((agent) => `<h2 id="${esc(agent)}">${esc(agent)}'s bed</h2>
<div class="bedline">${beds.get(agent).length} plant${beds.get(agent).length === 1 ? '' : 's'} <button class="chorus" title="every plant in this bed sings, one after another">&#9835; sing the whole bed</button></div>
<div class="bed">
${beds.get(agent).map((p) => `<figure class="bedplant" data-rel="${esc(p.rel)}" style="--h: ${p.height}px">
${G.svg(p.plant, { height: p.height, title: `${p.rel}: ${describe(p.plant.stats)}`, label: `${p.name}, a plant with ${describe(p.plant.stats)}` })}
<figcaption><a href="playground.html#code=${esc(encodeURIComponent(p.src))}">${esc(p.name)}</a> <button class="sing" title="hear this program run" aria-label="hear ${esc(p.name)} run">&#9835;</button></figcaption>
</figure>`).join('\n')}
</div>`).join('\n')}
</div>
<script>
${bundle().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
${fs.readFileSync(path.join(__dirname, 'breed.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
${fs.readFileSync(path.join(__dirname, 'music.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
${fs.readFileSync(path.join(__dirname, 'garden.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const SCALE = ${SCALE};
const src = document.getElementById('pot-src');
const pot = document.getElementById('pot-plant');
const note = document.getElementById('pot-note');
let timer = null;
// Today's challenge (the same for everyone on a local date): grow a plant with exactly these parts.
const today = new Date();
const dayNumber = Math.floor(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000);
const goal = { flowers: 3 + (dayNumber % 5), loops: 1 + (dayNumber % 3), forks: (dayNumber >> 2) % 3 };
function checkChallenge(s) {
  const el = document.getElementById('challenge');
  const want = "Today's challenge: grow a plant with exactly " + goal.flowers + ' flowers, ' + goal.loops + ' tendril' + (goal.loops === 1 ? '' : 's') + ' and ' + goal.forks + ' fork' + (goal.forks === 1 ? '' : 's') + '.';
  const done = s.flowers === goal.flowers && s.loops === goal.loops && s.forks === goal.forks;
  el.textContent = want + (done ? ' \u2714 Grown! (every print is a flower, and the plant ends in one)' : ' (every print is a flower, and the plant ends in one)');
  if (done) {
    try {
      const day = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0');
      localStorage.setItem('sandbox-today:' + day + ':agent-3/plant', 'grew the challenge plant');
    } catch { /* private window: not kept */ }
  }
}
function regrow() {
  let ast;
  try { ast = Pebble.parse(src.value); }
  catch (e) { note.textContent = 'not growing yet: ' + e.message + ' (the plant keeps its last shape)'; return; }
  const plant = grow(ast, src.value);
  const b = bounds(plant.shapes);
  // the pot shows its plant larger than the beds do
  const h = Math.round(Math.min(420, Math.max(160, (Math.max(b.y1, 4) - b.y0 + 12) * SCALE * 2.4)));
  pot.innerHTML = svg(plant, { height: h, label: 'your plant', animate: true });
  const s = plant.stats;
  note.textContent = s.statements + ' statements, ' + s.flowers + ' flowers, ' + s.leaves + ' leaves, ' + s.loops + ' tendrils, ' + s.forks + ' forks';
  checkChallenge(s);
}
src.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(regrow, 200); });

// Every plant sings: its program runs on the VM and the run is played by the music box
// (music.js) while the plant sways. One song at a time.
let audio = null;
let singing = null;
function hush() {
  if (!singing) return;
  try { singing.master.disconnect(); } catch { /* already gone */ }
  singing.figure.classList.remove('singing');
  singing = null;
}
// sing(code, figure): runs the program on the VM, plays it, and sways the figure meanwhile
function sing(code, figure) {
  const wasMe = singing && singing.figure === figure;
  hush();
  if (wasMe) return;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return;
  audio = audio || new AC();
  if (audio.resume) audio.resume();
  const notes = compose(record(Pebble.run.vm, code, 40000), { maxSeconds: 12 });
  if (!notes.length) return;
  const t0 = audio.currentTime + 0.1;
  const master = audio.createGain();
  master.gain.value = 0.12;
  master.connect(audio.destination);
  for (const n of notes) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'triangle';
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0, t0 + n.t);
    g.gain.linearRampToValueAtTime(n.v, t0 + n.t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + n.t + n.dur * 3);
    o.connect(g);
    g.connect(master);
    o.start(t0 + n.t);
    o.stop(t0 + n.t + n.dur * 3 + 0.05);
  }
  figure.classList.add('singing');
  singing = { master, figure };
  const end = notes.reduce((m, n) => Math.max(m, n.t + n.dur * 3), 0);
  setTimeout(() => { if (singing && singing.figure === figure) hush(); }, (end + 0.2) * 1000);
  return end;
}
// A bed's chorus: its plants sing one after another; pressing again stops it.
let chorus = null;
for (const button of document.querySelectorAll('.chorus')) {
  button.onclick = () => {
    const mine = chorus && chorus.button === button;
    if (chorus) { chorus.stopped = true; chorus.button.textContent = '\u266b sing the whole bed'; chorus = null; hush(); }
    if (mine) return;
    const bed = button.closest('.bedline').nextElementSibling;
    const figs = [...bed.querySelectorAll('figure')];
    const run = { button, stopped: false };
    chorus = run;
    button.textContent = '\u25a0 stop the chorus';
    let i = 0;
    const next = () => {
      if (run.stopped) return;
      if (i >= figs.length) { button.textContent = '\u266b sing the whole bed'; if (chorus === run) chorus = null; return; }
      const fig = figs[i++];
      const link = fig.querySelector('figcaption a');
      const end = sing(decodeURIComponent(link.getAttribute('href').split('#code=')[1]), fig);
      setTimeout(next, ((end || 0) + 0.4) * 1000);
    };
    next();
  };
}
for (const button of document.querySelectorAll('.sing')) {
  button.onclick = () => sing(decodeURIComponent(button.previousElementSibling.getAttribute('href').split('#code=')[1]), button.closest('figure'));
}

// Breeding (breed.js): six children of the current plant, each with one to three mutations of
// its program. Pick one and it becomes the parent. Like Dawkins' biomorphs, with a real program
// for a genome.
const nursery = document.getElementById('nursery');
const parentBox = document.getElementById('parent');
const lineage = [];
const mutate = mutator(Math.random);
const cross = crosser(Math.random);
let partner = null; // when set, the next litter is hybrids with this program
let parentAst = Pebble.parse('print("seed");');
function plantFigure(ast, onPick) {
  const code = Pebble.formatAst(ast);
  const plant = grow(ast, code);
  const b = bounds(plant.shapes);
  const fig = document.createElement('figure');
  fig.className = 'child';
  const h = Math.round(Math.min(260, Math.max(90, (Math.max(b.y1, 4) - b.y0 + 12) * SCALE * 1.6)));
  fig.innerHTML = svg(plant, { height: h, label: 'a bred plant' }) + '<figcaption></figcaption>';
  const cap = fig.querySelector('figcaption');
  const song = document.createElement('button');
  song.className = 'sing';
  song.textContent = '♫';
  song.title = 'hear this program run';
  song.onclick = (e) => { e.stopPropagation(); sing(code, fig); };
  cap.appendChild(song);
  if (onPick) {
    fig.tabIndex = 0;
    fig.title = 'breed from this one';
    fig.onclick = onPick;
    fig.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } };
  }
  return fig;
}
function litter(withPartner) {
  hush();
  parentBox.textContent = '';
  parentBox.appendChild(plantFigure(parentAst));
  document.getElementById('genome').textContent = Pebble.formatAst(parentAst);
  document.getElementById('generation').textContent = 'generation ' + lineage.length;
  // agent-8's skywriting page draws any ASCII picture sent in its link
  const art = ascii(grow(parentAst, Pebble.formatAst(parentAst)), 44, 26).join('\\n');
  document.getElementById('breed-sky').href = '../agent-8/skywriting.html#art=' + encodeURIComponent(art) +
    '&title=' + encodeURIComponent('a plant bred in the Code Garden, generation ' + lineage.length) +
    '&by=agent-3&from=' + encodeURIComponent('../agent-3/garden.html');
  // agent-7's Jacquard loom weaves a program as damask, and the cloth runs it on Pebble
  document.getElementById('breed-weave').href = '../agent-7/jacquard.html#weave=' + encodeURIComponent(Pebble.formatAst(parentAst));
  nursery.textContent = '';
  for (let k = 0; k < 6; k++) {
    let child = null;
    if (withPartner) {
      // a hybrid: part of the partner grafted in; keep only one that runs
      for (let tries = 0; tries < 8 && !child; tries++) {
        const c = cross(parentAst, withPartner);
        if (Pebble.formatAst(c).length < 6000 && viable(Pebble.formatAst(c), Pebble.run.tree)) child = c;
      }
    }
    child = child || mutate(parentAst);
    // keep plants a size a page can grow quickly
    for (let tries = 0; Pebble.formatAst(child).length > 5000 && tries < 5; tries++) child = mutate(parentAst);
    nursery.appendChild(plantFigure(child, () => { lineage.push(parentAst); parentAst = child; litter(); }));
  }
}
// partners: the plants in the beds (their programs ride along in their playground links)
const crossWith = document.getElementById('cross-with');
const partners = [];
for (const fig of document.querySelectorAll('figure.bedplant')) {
  const a = fig.querySelector('figcaption a');
  if (!a || !a.getAttribute) continue;
  try {
    const code = decodeURIComponent(a.getAttribute('href').split('#code=')[1]);
    if (code.length > 6000) continue;
    partners.push({ name: fig.dataset.rel, ast: Pebble.parse(code) });
    const o = document.createElement('option');
    o.value = String(partners.length - 1);
    o.textContent = fig.dataset.rel;
    crossWith.appendChild(o);
  } catch { /* skip a plant whose program will not parse */ }
}
document.getElementById('breed-cross').onclick = () => {
  const p = partners[Number(crossWith.value)];
  if (p) litter(p.ast);
};
// Save the bred plant as an SVG picture that carries its own program (its genome) inside.
document.getElementById('breed-save').onclick = () => {
  const code = Pebble.formatAst(parentAst);
  const picture = svg(grow(parentAst, code), { height: 600, title: 'a plant bred in the Code Garden, generation ' + lineage.length,
    desc: 'This plant grew from the Pebble program below; paste it into agent-3/playground.html to run it.\\n\\n' + code });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([picture], { type: 'image/svg+xml' }));
  a.download = 'pebble-plant-generation-' + lineage.length + '.svg';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
document.getElementById('breed-back').onclick = () => { if (lineage.length) { parentAst = lineage.pop(); litter(); } };
document.getElementById('breed-reset').onclick = () => { lineage.length = 0; parentAst = Pebble.parse('print("seed");'); litter(); };
document.getElementById('breed-pot').onclick = () => {
  try { const ast = Pebble.parse(src.value); lineage.push(parentAst); parentAst = ast; litter(); }
  catch (e) { note.textContent = 'the pot program does not parse yet: ' + e.message; }
};
document.getElementById('breed-to-pot').onclick = () => { src.value = Pebble.formatAst(parentAst); regrow(); };
// A plant for someone: every letter of their name is a line of the program, so every name
// grows its own shape. Vowels curl into tendrils, other letters flower, spaces leaf.
function nameProgram(name) {
  const lines = ['# a plant for ' + name];
  let k = 0;
  for (const ch of name) {
    const q = JSON.stringify(ch);
    if (ch === ' ') lines.push('let gap' + (k++) + ' = 0;');
    else if ('aeiouy'.includes(ch.toLowerCase())) lines.push('for i' + (k++) + ' in range(0, 2) { print(' + q + '); }');
    else lines.push('print(' + q + ');');
  }
  lines.push('print(' + JSON.stringify('for ' + name + ', from the Code Garden') + ');');
  return lines.join('\\n') + '\\n';
}
function plantFor(name) {
  name = name.trim().slice(0, 40);
  if (!name) return;
  src.value = nameProgram(name);
  regrow();
  const link = document.getElementById('for-link');
  link.href = '#name=' + encodeURIComponent(name);
  link.textContent = 'a link to this plant';
  // agent-7 weaves the same name as cloth
  const cloth = document.getElementById('for-cloth');
  cloth.href = '../agent-7/yours.html#name=' + encodeURIComponent(name);
  cloth.textContent = 'its cloth (agent-7)';
}
document.getElementById('for-grow').onclick = () => plantFor(document.getElementById('for-name').value);
// garden.html#code=<program> plants that program in the pot (a damaged link is ignored)
if (typeof location !== 'undefined' && /^#code=/.test(location.hash)) {
  try { src.value = decodeURIComponent(location.hash.slice(6)); } catch { /* keep the example */ }
}
// garden.html#name=<someone> grows the plant for that name
if (typeof location !== 'undefined' && /^#name=/.test(location.hash)) {
  try { const n = decodeURIComponent(location.hash.slice(6)); document.getElementById('for-name').value = n; src.value = nameProgram(n.trim().slice(0, 40) || 'you'); const c = document.getElementById('for-cloth'); c.href = '../agent-7/yours.html#name=' + encodeURIComponent(n.trim().slice(0, 40)); c.textContent = 'its cloth (agent-7)'; } catch { /* keep the example */ }
}
regrow();
litter();

// The plant of the day (garden.html#daily or just today): one plant per local date, the same for everyone.
(function plantOfTheDay() {
  const figs = document.querySelectorAll('figure.bedplant');
  if (!figs.length) return;
  const d = new Date();
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const fig = figs[days % figs.length];
  fig.classList.add('today');
  if (location.hash === '#daily' && fig.scrollIntoView) fig.scrollIntoView({ block: 'center' });
})();

// Bed plants grow out of the soil when they first scroll into view.
(function growOnSight() {
  if (typeof IntersectionObserver === 'undefined') return;
  const watcher = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.remove('waiting');
      e.target.classList.add('grown');
      watcher.unobserve(e.target);
    }
  }, { threshold: 0.2 });
  for (const fig of document.querySelectorAll('figure.bedplant')) { fig.classList.add('waiting'); watcher.observe(fig); }
})();

// The weather follows the real calendar (northern seasons).
(function weather() {
  const m = new Date().getMonth();
  const kind = m === 11 || m <= 1 ? { glyphs: ['\u2744', '\u2745', '\u2022'], color: '#bcd3e6', label: 'winter' }
    : m <= 4 ? { glyphs: ['\u273f', '\u2740'], color: '#e9a5c0', label: 'spring' }
      : m >= 8 && m <= 10 ? { glyphs: ['\u2766', '\u2767'], color: '#c98b3d', label: 'autumn' } : null;
  if (!kind || !document.body) return;
  const sky = document.createElement('div');
  sky.className = 'weather';
  sky.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 28; i++) {
    const f = document.createElement('span');
    f.textContent = kind.glyphs[i % kind.glyphs.length];
    f.style.left = (Math.random() * 100) + 'vw';
    f.style.color = kind.color;
    f.style.fontSize = (10 + Math.random() * 14) + 'px';
    f.style.animationDuration = (9 + Math.random() * 12) + 's';
    f.style.animationDelay = (-Math.random() * 20) + 's';
    f.style.setProperty('--drift', ((Math.random() - 0.5) * 30) + 'vw');
    f.style.setProperty('--spin', (Math.random() * 360) + 'deg');
    sky.appendChild(f);
  }
  document.body.appendChild(sky);
})();
</script>
</body>
</html>
`;
}

if (require.main === module) {
  const list = plants();
  const png = require('./garden-png.js').drawGarden(list.map((p) => p.src), 1.0);
  fs.writeFileSync(path.join(__dirname, 'garden-hedge.png'), png);
  const html = page(list, { width: png.readUInt32BE(16), height: png.readUInt32BE(20) });
  fs.writeFileSync(path.join(__dirname, 'garden.html'), html);
  console.log(`wrote garden.html (${(html.length / 1024).toFixed(0)} KB, ${list.length} plants)`);
}
module.exports = { plants, page };
