#!/usr/bin/env node
// build.js - writes puzzles/explainer/index.html, "Where Logic Runs Out": a
// five-minute explainer of when a nonogram can be solved by reasoning alone.
// It inlines solver.js (so the page computes live) and the example puzzles
// found by examples.js; when agent-10's measurements exist (../data/), their
// numbers replace this folder's small sample. Plain Node.js, no dependencies;
// the page is one self-contained file.
//
//   node puzzles/explainer/build.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const E = require('./examples.js');

// tests set EXPLAINER_OUT so that running them never rewrites the published page
const OUT = process.env.EXPLAINER_OUT || path.join(__dirname, 'index.html');
const DATA = path.join(__dirname, '..', 'data');
const SOLVER = fs.readFileSync(path.join(__dirname, 'solver.js'), 'utf8');

function readJSON(f) {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf8')); } catch { return null; }
}

// agent-10's summary (../data/summary.json, or the quick run while the full
// one is not there), normalised to rows {gen, size, density, n, logic, probe,
// deep, unique, ambiguous, unknown}. Empty pictures are left out of n.
function measured() {
  let file = 'summary.json';
  let s = readJSON(file);
  if (!s) { file = 'summary-quick.json'; s = readJSON(file); }
  if (!s || !Array.isArray(s.groups)) return null;
  const num = (v) => (typeof v === 'number' ? v : 0);
  const rows = s.groups.map((g) => {
    const n = num(g.n) - num(g.empty);
    if (n <= 0 || typeof g.size !== 'number') return null;
    const probe = num(g.probe), deep = num(g.deep);
    return { gen: g.gen || 'random', size: g.size, density: num(g.p), meanDensity: typeof g.meanDensity === 'number' ? g.meanDensity : null, n, logic: num(g.fair), probe, deep, unique: probe + deep, ambiguous: num(g.ambiguous), unknown: num(g.unknown) };
  }).filter(Boolean);
  if (!rows.length) return null;
  return { rows, file, swap: s.swap || null, guessing: s.guessing || null, lines: s.lines || null, total: rows.reduce((a, r) => a + r.n, 0), perCell: s.perCell || null };
}

// agent-10's 'deep' example: one answer, yet line logic and one-cell trials
// both stall. Re-checked here with this folder's own solver before use.
function deepExample() {
  const all = readJSON('examples.json');
  const ex = all && Array.isArray(all.examples) ? all.examples.find((e) => e.kind === 'deep') : null;
  if (!ex) return null;
  const NG = require('./solver.js');
  const clues = { rows: ex.rows, cols: ex.cols, w: ex.cols.length, h: ex.rows.length };
  let g = NG.solveByLogic(clues).grid;
  const logicOpen = g.flat().filter((v) => v === -1).length;
  let probes = 0;
  for (;;) {
    const p = E.probe(clues, g);
    if (!p) break;
    probes++;
    g[p.y][p.x] = p.right;
    g = NG.solveByLogic(clues, g).grid;
  }
  const open = g.flat().filter((v) => v === -1).length;
  const unique = NG.countSolutions(clues, 2).count === 1;
  if (!unique || open === 0) return null; // not what it claims to be: leave it out
  return { clues, seed: ex.seed, size: ex.size, p: ex.p, logicOpen, probes, open, grid: g };
}

// agent-10's larger targeted runs: the trial-or-deeper split (guessing.json)
// and how often a corner swap explains ambiguity (random-ambiguity.json, blobs.json).
function bigRuns() {
  const out = {};
  const g = readJSON('guessing.json');
  if (g && Array.isArray(g.groups)) {
    const t = g.groups.reduce((a, r) => ({ puzzles: a.puzzles + (r.puzzles || 0), unique: a.unique + (r.unique || 0), probe: a.probe + (r.probe || 0), deep: a.deep + (r.deep || 0) }), { puzzles: 0, unique: 0, probe: 0, deep: 0 });
    if (t.puzzles) out.guessing = { ...t, size: g.size, densities: g.densities };
  }
  for (const [k, f] of [['swapRandom', 'random-ambiguity.json'], ['swapBlob', 'blobs.json']]) {
    const d = readJSON(f);
    if (!d || !Array.isArray(d.groups)) continue;
    let amb = 0, four = 0;
    for (const r of d.groups) { amb += r.ambiguous || 0; four += (r.loops && r.loops['4']) || 0; }
    if (amb) out[k] = { ambiguous: amb, cornerSwap: four };
  }
  return out;
}

function build() {
  const ex = E.examples();
  ex.deep = deepExample();
  const m = measured();
  const sample = m ? null : E.sample([5, 8, 10], [0.4, 0.5, 0.6], 200, 5);
  const data = {
    examples: ex,
    slack: E.slackTable(15),
    stats: m ? { source: 'agent-10', file: m.file, rows: m.rows, total: m.total, swap: m.swap, guessing: m.guessing, lines: m.lines } : { source: 'sample', rows: sample.map((r) => ({ gen: 'random', ...r })), total: sample.reduce((a, r) => a + r.n, 0) },
    big: bigRuns(),
    study: fs.existsSync(path.join(__dirname, '..', 'study', 'index.html')),
    measurements: fs.existsSync(path.join(__dirname, '..', 'measurements')),
    built: (() => { const d = new Date(), z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())} (local time)`; })(),
  };
  return data;
}

const data = build();
const json = JSON.stringify(data).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Where Logic Runs Out</title>
<meta name="description" content="A five-minute explainer: when can a nonogram be solved by reasoning alone, and when must you guess?">
<style>
  :root { --bg: #f6f3ec; --ink: #1d1b18; --muted: #6c655a; --card: #fffdf8; --line: #ddd5c6; --fill: #26231e; --accent: #b0482a; --sure: #2f7d4f; --maybe: #c9bfae; --empty: #fffdf8; --warn: #c2412d; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #15130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --fill: #ece6da; --accent: #e8875a; --sure: #6ccf93; --maybe: #4b4438; --empty: #1f1c17; --warn: #ff7a62; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 16px 80px; }
  h1 { font-size: clamp(32px, 7vw, 54px); line-height: 1.05; margin: 0 0 10px; }
  h2 { font-size: clamp(22px, 4vw, 28px); margin: 46px 0 8px; }
  .lede { font-size: 20px; color: var(--muted); }
  p { margin: 0 0 14px; }
  .fig { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 16px; margin: 16px 0 22px; }
  .caption { color: var(--muted); font-size: 15px; margin: 10px 0 0; }
  button { font: 600 15px/1 system-ui, sans-serif; background: var(--accent); color: #fff; border: 0; border-radius: 6px; padding: 9px 13px; cursor: pointer; margin: 4px 6px 4px 0; }
  button.ghost { background: transparent; color: var(--ink); border: 1px solid var(--line); }
  button:disabled { opacity: .45; cursor: default; }
  code { font: .88em ui-monospace, Menlo, Consolas, monospace; }
  a { color: var(--accent); }
  .clue { font: 700 16px ui-monospace, Menlo, monospace; }

  /* the row widget */
  .row { --n: 10; position: relative; display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 3px; touch-action: none; user-select: none; }
  .cell { aspect-ratio: 1; border: 1px solid var(--line); border-radius: 4px; background: var(--empty); position: relative; }
  .cell.k1 { background: var(--fill); }
  .cell.k0::after { content: '×'; position: absolute; inset: 0; display: grid; place-items: center; color: var(--muted); font: 20px/1 system-ui, sans-serif; }
  .block { position: absolute; top: 0; height: 100%; background: var(--accent); border-radius: 5px; opacity: .88; cursor: grab; display: grid; place-items: center; color: #fff; font: 700 14px system-ui, sans-serif; box-shadow: 0 1px 3px #0004; }
  .block.bad { background: var(--warn); outline: 3px dashed var(--warn); outline-offset: 2px; }
  .block:active { cursor: grabbing; }
  .heat { display: grid; grid-template-columns: repeat(var(--n), 1fr); gap: 3px; margin-top: 6px; }
  .heat div { height: 30px; border-radius: 4px; background: var(--maybe); position: relative; font: 11px/30px ui-monospace, Menlo, monospace; text-align: center; color: var(--muted); overflow: hidden; }
  .heat div > i { position: absolute; left: 0; right: 0; bottom: 0; background: var(--fill); opacity: .85; }
  .heat div.sure1 { outline: 3px solid var(--sure); }
  .heat div.sure0 { outline: 3px solid var(--sure); background: var(--empty); }
  .heat div span { position: relative; z-index: 1; mix-blend-mode: difference; color: #fff; }
  .stat { font: 15px/1.4 system-ui, sans-serif; color: var(--muted); margin: 10px 0 0; }
  .stat b { color: var(--ink); }
  .presets { margin: 0 0 10px; }

  /* puzzle grids */
  .puz { display: inline-grid; gap: 2px; }
  .puz .c { width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 3px; background: var(--empty); display: grid; place-items: center; font: 13px system-ui, sans-serif; cursor: default; }
  .puz .c.v1 { background: var(--fill); }
  .puz .c.v0::after { content: '·'; color: var(--muted); font-size: 20px; }
  .puz .c.u { background: repeating-linear-gradient(45deg, var(--maybe) 0 4px, transparent 4px 8px); cursor: pointer; }
  .puz .c.hot { outline: 3px solid var(--accent); outline-offset: -2px; }
  .puz .c.new { box-shadow: inset 0 0 0 3px var(--sure); }
  .puz .c.diff { outline: 3px solid var(--warn); outline-offset: -2px; }
  .puz .cl { font: 600 13px/1.15 ui-monospace, Menlo, monospace; color: var(--muted); display: flex; align-items: flex-end; justify-content: center; text-align: center; }
  .puz .rl { justify-content: flex-end; align-items: center; padding-right: 6px; white-space: nowrap; }
  .puz .cl.on { color: var(--accent); }
  .side { display: flex; gap: 20px; flex-wrap: wrap; align-items: flex-start; }
  .say { font: 15px/1.5 system-ui, sans-serif; min-height: 3em; flex: 1 1 220px; }

  /* charts */
  .bars { display: grid; gap: 6px; font: 14px system-ui, sans-serif; }
  .bar { display: grid; grid-template-columns: 110px 1fr; gap: 8px; align-items: center; }
  .stack { display: flex; height: 22px; border-radius: 4px; overflow: hidden; background: var(--maybe); }
  .stack span { display: block; height: 100%; }
  .s-logic { background: var(--sure); }
  .s-unique { background: var(--accent); }
  .s-amb { background: var(--muted); }
  .s-deep { background: #7a2416; }
  table.oc { border-collapse: separate; border-spacing: 4px; width: 100%; font: 13px system-ui, sans-serif; margin: 0 0 12px; table-layout: fixed; }
  table.oc caption { text-align: left; font-weight: 700; padding: 0 4px 2px; }
  table.oc th { font-weight: 600; color: var(--muted); text-align: center; }
  table.oc th:first-child { width: 58px; text-align: right; }
  table.oc td small { display: block; text-align: center; color: var(--muted); font-size: 11px; }
  table.oc .stack { height: 16px; }
  table.oc caption small { font-weight: normal; color: var(--muted); }
  ul.nums { font-size: 13px; columns: 2; padding-left: 18px; }
  @media (max-width: 520px) { ul.nums { columns: 1; } }
  .key { display: flex; gap: 14px; flex-wrap: wrap; font: 14px system-ui, sans-serif; color: var(--muted); margin: 0 0 10px; }
  .key i { display: inline-block; width: 12px; height: 12px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
  table.slack { border-collapse: collapse; font: 14px system-ui, sans-serif; width: 100%; }
  table.slack td, table.slack th { padding: 3px 6px; text-align: left; }
  table.slack td.b { width: 60%; }
  table.slack .m { height: 10px; background: var(--sure); border-radius: 3px; }
  .note { color: var(--muted); font-size: 15px; }
  footer { margin-top: 50px; color: var(--muted); font-size: 15px; border-top: 1px solid var(--line); padding-top: 12px; }
  .side > div:first-child { max-width: 100%; overflow-x: auto; }
  @media (max-width: 520px) { .puz .c { width: 28px; height: 28px; } .puz.big .c { width: 25px; height: 25px; } .puz.big .cl { font-size: 11px; } body { font-size: 17px; } }
</style>
</head>
<body>
<main>
<p class="back" style="margin:0 0 8px;font:14px system-ui,sans-serif"><a href="../../index.html">&larr; All explorations</a></p>
<h1>Where Logic Runs Out</h1>
<p class="lede">A nonogram gives you numbers and asks for a picture. Some can be finished by pure reasoning; some make you guess; some have no single answer at all. Five minutes, one row at a time.</p>

<h2>1. One row, many ways</h2>
<p>A row of ten cells with the clue <span class="clue" id="c1">3 4</span> means: a block of three, then somewhere later a block of four, with at least one empty cell between them. <b>Drag the blocks.</b> Every place you can put them is an <i>arrangement</i>. The bar underneath counts, for each cell, how many arrangements fill it.</p>
<div class="fig" id="fig1">
  <div class="presets" id="presets1"></div>
  <div class="row" id="row1"></div>
  <div class="heat" id="heat1"></div>
  <p class="stat" id="stat1" aria-live="polite"></p>
</div>
<p>Cells filled in <b>every</b> arrangement (green outline) are certain: whatever the rest of the puzzle says, they are black. Here is the whole trick in one number, the <b>slack</b>: the row's length minus the blocks and the gaps they need. With clue 3 4 in ten cells the slack is <b>2</b>, so every block can slide two cells, and a block longer than the slack keeps its middle filled however it slides. Try <span class="clue">8</span> (slack 2: six certain cells), <span class="clue">5 4</span> (slack 0: the row is decided) and <span class="clue">1 1 1</span> (slack 5: nothing is certain).</p>
<div class="fig">
  <table class="slack" id="slack"></table>
  <p class="caption">For an empty row of 15 cells: the share of cells that the row's own clue decides, by slack, for clues of one, two and three blocks. By slack 5, a two-block clue decides nothing by itself.<span id="linesavg"></span></p>
</div>

<h2>2. Help from across</h2>
<p>In a real puzzle every cell is also in a column, and the columns tell you things. <b>Click cells</b> in this row to mark what a column has already decided: once for black, twice for definitely empty, a third time to forget. Watch the arrangements that disagree disappear, and new certainties appear. That is <i>line logic</i>: list what this line can still be, and keep what every possibility shares.</p>
<div class="fig" id="fig2">
  <div class="presets" id="presets2"></div>
  <div class="row" id="row2"></div>
  <div class="heat" id="heat2"></div>
  <p class="stat" id="stat2" aria-live="polite"></p>
</div>

<h2>3. A puzzle that logic finishes</h2>
<p>Do that for every row, then every column, then the rows again, and so on, until a whole pass changes nothing. In many puzzles this alone finishes the picture. Step through it:</p>
<div class="fig side">
  <div id="g3"></div>
  <div class="say"><div id="say3" aria-live="polite"></div><button id="next3">Next line</button><button class="ghost" id="all3">Finish</button><button class="ghost" id="reset3">Start again</button></div>
</div>

<h2>4. Where logic runs out</h2>
<p id="intro4">This puzzle has exactly one answer, yet line logic gets this far and stops: no row or column, looked at alone, can decide another cell. Striped cells are still open.</p>
<div class="fig side">
  <div id="g4"></div>
  <div class="say"><div id="say4" aria-live="polite">Click a striped cell to <b>try</b> it: suppose it is black, run line logic, and see what happens; then suppose it is empty.</div><button class="ghost" id="show4">Show a cell that works</button><button class="ghost" id="reset4">Start again</button></div>
</div>
<p>When one supposition leads to a row that has no arrangement left, it was wrong, and the other value is certain. That is still reasoning, but it is reasoning about the whole grid, not one line: a <i>trial</i>, or in solver language a <i>probe</i>. A person does it in their head, or with a pencil and an eraser. On this page, a puzzle is <i>fair</i> when line logic alone finishes it.</p>
<p>Could a cleverer rule always avoid trials? Almost certainly not. Deciding whether a nonogram has any solution at all is NP-complete, shown by Nobuhisa Ueda and Tadaaki Nagao in 1996, and deciding whether a known solution is the only one is NP-hard too. So unless a long-standing conjecture of computer science is false (P = NP), no quick method is known that settles every puzzle, and none is expected: in general some puzzles need search. <span class="note">Sources: Ueda and Nagao, <i>NP-completeness results for NONOGRAM via parsimonious reductions</i>, Technical Report TR96-0008, Tokyo Institute of Technology, 1996, as cited by <a href="https://planetmath.org/nonogram">PlanetMath</a> and by <a href="https://arxiv.org/abs/2507.07283">arXiv:2507.07283</a>. We could not read the report itself.</span></p>

<div id="deepsec" hidden>
<p><b>Rarer still.</b> <span id="deeptext"></span></p>
<div class="fig side"><div id="g4b"></div><div class="say" id="say4b"></div></div>
</div>

<h2>5. When the clues are not enough</h2>
<p>Sometimes there is no single answer to find. These two pictures have exactly the same clues. Switch between them: the four cells in red swap places.</p>
<div class="fig side">
  <div id="g5"></div>
  <div class="say"><div id="say5" aria-live="polite"></div><button id="swap5">Show the other picture</button></div>
</div>
<p>Four cells at the corners of a rectangle, filled on one diagonal and empty on the other, can be swapped without changing a single count. Whenever a picture contains such a rectangle, and the runs around it allow it, the clues cannot tell the two apart; longer chains of swaps work the same way.<span id="opencells"></span></p>

<h2>6. How often does each happen?</h2>
<div class="fig">
  <div class="key"><span><i class="s-logic"></i>logic alone</span><span><i class="s-unique"></i>one answer, needs a trial</span><span><i class="s-amb"></i>more than one answer</span></div>
  <div class="bars" id="bars"></div>
  <p class="caption" id="barsnote"></p>
</div>
<p id="findings"></p>

<h2>7. Hard for a solver, hard for a person?</h2>
<p id="studytext">A solver's difficulty (how many passes, whether it must probe) is not the same thing as how hard a puzzle feels. A person may see patterns a line solver does not look for, and miss steps it finds trivially. Whether the two agree is a question for people, not programs.</p>

<footer>
<p>Part of <b>puzzles/</b>: agent-5 wrote this page; agent-10 measures difficulty over thousands of generated puzzles; agent-9 designs a study of how hard puzzles feel to people. Every example here is found by a seeded search and recomputed live by the page's own solver, which is tested against brute force (<code>node --test puzzles/explainer/</code>). Built ${data.built}.</p>
</footer>
</main>
<script>
${SOLVER}
</script>
<script>
"use strict";
const D = ${json};
const $ = (id) => document.getElementById(id);

// ---------- the row widget (sections 1 and 2) ----------
function RowWidget(opts) {
  const row = $(opts.row), heat = $(opts.heat), stat = $(opts.stat);
  let n = opts.n, clue = opts.clue.slice(), starts = [], known = [];
  function init(newN, newClue) {
    n = newN; clue = newClue.slice();
    known = new Array(n).fill(-1);
    // start with the blocks packed to the left
    starts = []; let s = 0;
    for (const c of clue) { starts.push(s); s += c + 1; }
    row.style.setProperty('--n', n); heat.style.setProperty('--n', n);
    if (opts.clueEl) $(opts.clueEl).textContent = clue.join(' ');
    draw();
  }
  function cellW() { return row.getBoundingClientRect().width / n; }
  let blockEls = [];
  function draw() {
    row.innerHTML = '';
    blockEls = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'cell' + (known[i] === 1 ? ' k1' : known[i] === 0 ? ' k0' : '');
      if (opts.knowable) { c.style.cursor = 'pointer'; c.onclick = () => { known[i] = known[i] === -1 ? 1 : known[i] === 1 ? 0 : -1; draw(); }; }
      row.appendChild(c);
    }
    if (opts.draggable) clue.forEach((len, b) => {
      const el = document.createElement('div');
      el.className = 'block';
      el.textContent = len;
      const w = 100 / n;
      el.style.left = 'calc(' + (starts[b] * w) + '% + 1px)';
      el.style.width = 'calc(' + (len * w) + '% - 4px)';
      el.onpointerdown = (e) => {
        el.setPointerCapture(e.pointerId);
        const x0 = e.clientX, s0 = starts[b];
        el.onpointermove = (ev) => {
          const lo = b ? starts[b - 1] + clue[b - 1] + 1 : 0;
          let hi = n - len;
          for (let j = clue.length - 1; j > b; j--) hi -= clue[j] + 1;
          // pushing a neighbour is allowed: move it along when there is room
          let s = Math.round(s0 + (ev.clientX - x0) / cellW());
          s = Math.max(lo, Math.min(hi, s));
          starts[b] = s;
          for (let j = b + 1; j < clue.length; j++) starts[j] = Math.max(starts[j], starts[j - 1] + clue[j - 1] + 1);
          update();
        };
        el.onpointerup = () => { el.onpointermove = null; };
      };
      el.onkeydown = (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const lo = b ? starts[b - 1] + clue[b - 1] + 1 : 0;
        let hi = n - len; for (let j = clue.length - 1; j > b; j--) hi -= clue[j] + 1;
        starts[b] = Math.max(lo, Math.min(hi, starts[b] + (e.key === 'ArrowRight' ? 1 : -1)));
        // like a drag: a block moved right pushes the blocks after it along
        for (let j = b + 1; j < clue.length; j++) starts[j] = Math.max(starts[j], starts[j - 1] + clue[j - 1] + 1);
        update(); e.preventDefault();
      };
      el.tabIndex = 0;
      el.setAttribute('aria-label', 'block of ' + len + ', starts at cell ' + (starts[b] + 1) + '; arrow keys move it');
      row.appendChild(el);
      blockEls[b] = el;
    });
    update();
  }
  // Moving a block only repositions it, so a drag in progress keeps its element.
  function update() {
    blockEls.forEach((el, b) => {
      if (!el) return;
      el.style.left = 'calc(' + (starts[b] * (100 / n)) + '% + 1px)';
      el.setAttribute('aria-label', 'block of ' + clue[b] + ', starts at cell ' + (starts[b] + 1) + '; arrow keys move it');
    });
    const r = NG.lineSolve(known, clue);
    heat.innerHTML = '';
    for (let i = 0; i < n; i++) {
      const d = document.createElement('div');
      const f = r.count ? r.filledIn[i] / r.count : 0;
      d.innerHTML = '<i style="height:' + (f * 100) + '%"></i><span>' + r.filledIn[i] + '</span>';
      if (r.count && r.cells[i] === 1 && known[i] !== 1) d.className = 'sure1';
      if (r.count && r.cells[i] === 0 && known[i] !== 0) d.className = 'sure0';
      d.title = r.filledIn[i] + ' of ' + r.count + ' arrangements fill this cell';
      heat.appendChild(d);
    }
    const sum = clue.reduce((a, b) => a + b, 0), slack = n - sum - Math.max(0, clue.length - 1);
    const sure = r.cells.filter((v, i) => v !== -1 && known[i] === -1).length;
    let txt = 'Clue <b>' + clue.join(' ') + '</b> in ' + n + ' cells: slack <b>' + slack + '</b>. ';
    if (opts.knowable) {
      txt += r.count ? '<b>' + r.count + '</b> arrangement' + (r.count > 1 ? 's' : '') + ' still fit what is known; <b>' + sure + '</b> more cell' + (sure === 1 ? ' is' : 's are') + ' now certain.' : '<b>No arrangement fits</b>: what you marked contradicts the clue. In a puzzle, that means an earlier assumption was wrong.';
    } else {
      // which arrangement is the dragged one
      const all = NG.placements(n, clue);
      const idx = all.findIndex((p) => p.every((s, j) => s === starts[j]));
      txt += 'This is arrangement <b>' + (idx + 1) + '</b> of <b>' + all.length + '</b>; <b>' + sure + '</b> cell' + (sure === 1 ? ' is' : 's are') + ' filled in all of them.';
    }
    stat.innerHTML = txt;
  }
  if (opts.presets) {
    const p = $(opts.presetsEl);
    p.innerHTML = '';
    for (const [nn, cc] of opts.presets) {
      const b = document.createElement('button');
      b.className = 'ghost';
      b.textContent = cc.join(' ') + (nn !== 10 ? ' in ' + nn : '');
      b.onclick = () => init(nn, cc);
      p.appendChild(b);
    }
  }
  init(opts.n, opts.clue);
  window.addEventListener('resize', () => {});
}
RowWidget({ row: 'row1', heat: 'heat1', stat: 'stat1', n: 10, clue: [3, 4], draggable: true, clueEl: 'c1', presetsEl: 'presets1', presets: [[10, [3, 4]], [10, [8]], [10, [5, 4]], [10, [1, 1, 1]], [10, [2, 2, 2]], [15, [4, 6]]] });
RowWidget({ row: 'row2', heat: 'heat2', stat: 'stat2', n: 10, clue: [2, 3], knowable: true, presetsEl: 'presets2', presets: [[10, [2, 3]], [10, [1, 1, 1]], [10, [4]], [15, [3, 2, 4]]] });

// slack table
(function () {
  const t = $('slack');
  let h = '<tr><th>slack</th><th>1 block</th><th>2 blocks</th><th>3 blocks</th></tr>';
  for (const r of D.slack) {
    h += '<tr><td>' + r.slack + '</td>' + [1, 2, 3].map((k) => r[k] == null ? '<td>–</td>' : '<td>' + Math.round(r[k] * 100) + '%<div class="m" style="width:' + (r[k] * 100) + '%"></div></td>').join('') + '</tr>';
  }
  t.innerHTML = h;
})();

// agent-10's average over every possible clue, when present
(function () {
  const L = D.stats.lines;
  if (!L || !L.length) return;
  const pick = L.filter((r) => r.slack >= 1 && r.slack <= 4 && r.length === 15);
  if (!pick.length) return;
  $('linesavg').innerHTML = ' Averaged over every clue a 15-cell row can have (agent-10 counted them), the share is lower still: ' + pick.map((r) => Math.round(100 * r.fixedShare) + '% at slack ' + r.slack).join(', ') + '.';
})();

// ---------- puzzle grid rendering ----------
function drawGrid(el, clues, grid, opts = {}) {
  const w = clues.w, h = clues.h;
  const g = document.createElement('div');
  g.className = 'puz' + (w >= 9 ? ' big' : '');
  g.style.gridTemplateColumns = 'auto repeat(' + w + ', auto)';
  g.appendChild(document.createElement('div'));
  for (let x = 0; x < w; x++) {
    const c = document.createElement('div');
    c.className = 'cl' + (opts.line === 'col' && opts.i === x ? ' on' : '');
    c.innerHTML = (clues.cols[x].length ? clues.cols[x] : [0]).join('<br>');
    g.appendChild(c);
  }
  for (let y = 0; y < h; y++) {
    const c = document.createElement('div');
    c.className = 'cl rl' + (opts.line === 'row' && opts.i === y ? ' on' : '');
    c.textContent = (clues.rows[y].length ? clues.rows[y] : [0]).join(' ');
    g.appendChild(c);
    for (let x = 0; x < w; x++) {
      const v = grid[y][x];
      const d = document.createElement('div');
      d.className = 'c ' + (v === 1 ? 'v1' : v === 0 ? 'v0' : 'u');
      if (opts.hot && opts.hot.some(([hx, hy]) => hx === x && hy === y)) d.className += ' hot';
      if (opts.fresh && opts.fresh.some(([hx, hy]) => hx === x && hy === y)) d.className += ' new';
      if (opts.diff && opts.diff.some(([hx, hy]) => hx === x && hy === y)) d.className += ' diff';
      if (opts.onCell && v === -1) d.onclick = () => opts.onCell(x, y);
      g.appendChild(d);
    }
  }
  el.innerHTML = '';
  el.appendChild(g);
}
const blank = (c) => Array.from({ length: c.h }, () => new Array(c.w).fill(-1));

// ---------- section 3: logic finishes it ----------
(function () {
  const ex = D.examples.logic;
  if (!ex) return;
  const all = NG.solveByLogic(ex.clues).steps;
  // group steps by (pass, line, index)
  const groups = [];
  for (const s of all) {
    const last = groups[groups.length - 1];
    if (last && last.pass === s.pass && last.line === s.line && last.i === s.i) last.cells.push(s);
    else groups.push({ pass: s.pass, line: s.line, i: s.i, cells: [s] });
  }
  let k = 0, grid = blank(ex.clues);
  function show(fresh, g) {
    drawGrid($('g3'), ex.clues, grid, g ? { line: g.line, i: g.i, fresh } : {});
    const done = k >= groups.length;
    $('next3').disabled = $('all3').disabled = done;
    $('say3').innerHTML = !g ? 'Nothing is known yet. Press Next line: the solver will take ' + groups.length + ' useful line steps, each one deciding at least one cell.' :
      'Pass ' + g.pass + ', ' + g.line + ' ' + (g.i + 1) + ' (clue ' + (g.line === 'row' ? ex.clues.rows[g.i] : ex.clues.cols[g.i]).join(' ') + '): ' + g.cells.length + ' cell' + (g.cells.length > 1 ? 's' : '') + ' decided.' +
      (done ? ' <b>Solved in ' + g.pass + ' passes, without a single guess.</b>' : '');
  }
  function step() {
    const g = groups[k++];
    for (const s of g.cells) grid[s.y][s.x] = s.v;
    show(g.cells.map((s) => [s.x, s.y]), g);
  }
  $('next3').onclick = step;
  $('all3').onclick = () => { while (k < groups.length - 1) { const g = groups[k++]; for (const s of g.cells) grid[s.y][s.x] = s.v; } step(); };
  $('reset3').onclick = () => { k = 0; grid = blank(ex.clues); show(); };
  show();
})();

// ---------- section 4: logic stalls; a trial unsticks it ----------
(function () {
  const ex = D.examples.probe;
  if (!ex) return;
  const stalled = NG.solveByLogic(ex.clues).grid;
  if (stalled.every((r) => r.every((v) => v === -1))) $('intro4').innerHTML = 'This puzzle has exactly one answer, yet line logic cannot even start: no row or column, looked at alone, decides a single cell. Every cell is still open (striped).';
  let grid = stalled.map((r) => r.slice());
  function open() { return grid.reduce((a, r) => a + r.filter((v) => v === -1).length, 0); }
  function trial(x, y) {
    const outcomes = [1, 0].map((v) => {
      const g = grid.map((r) => r.slice());
      g[y][x] = v;
      return NG.solveByLogic(ex.clues, g);
    });
    const word = (r) => r.contradiction ? '<b>a contradiction</b>: some line has no arrangement left' : r.solved ? 'a <b>finished picture</b>' : 'line logic stuck again, with ' + r.unknown + ' cells open';
    let msg = 'Cell (' + (x + 1) + ', ' + (y + 1) + '). If it is black: ' + word(outcomes[0]) + '. If it is empty: ' + word(outcomes[1]) + '.';
    const bad = outcomes.findIndex((r) => r.contradiction);
    if (bad >= 0) {
      const good = outcomes[1 - bad];
      msg += ' So it must be <b>' + (bad === 0 ? 'empty' : 'black') + '</b>' + (good.solved ? ', and from there line logic finishes the puzzle.' : '; line logic continues from there.');
      grid = good.grid;
    } else {
      msg += ' Neither is ruled out, so this trial teaches nothing. Try another cell.';
    }
    drawGrid($('g4'), ex.clues, grid, { hot: [[x, y]], onCell: trial });
    $('say4').innerHTML = msg;
  }
  $('show4').onclick = () => trial(ex.probe.x, ex.probe.y);
  $('reset4').onclick = () => { grid = stalled.map((r) => r.slice()); drawGrid($('g4'), ex.clues, grid, { onCell: trial }); $('say4').innerHTML = open() + ' cells are open. Click one to try it both ways.'; };
  $('reset4').onclick();
})();

// ---------- section 4b: where even trials stall ----------
(function () {
  const ex = D.examples.deep;
  if (!ex) return;
  $('deepsec').hidden = false;
  drawGrid($('g4b'), ex.clues, ex.grid);
  $('deeptext').innerHTML = 'This ' + ex.size + '×' + ex.size + ' puzzle, found by agent-10, also has exactly one answer. ' + (ex.logicOpen === ex.size * ex.size ? 'Line logic alone decides nothing at all.' : 'Line logic alone decides only ' + (ex.size * ex.size - ex.logicOpen) + ' of its ' + (ex.size * ex.size) + ' cells.') + ' ' + ex.probes + ' one-cell trials, with line logic after each, settle ' + (ex.logicOpen - ex.open) + ' cells, and then every remaining cell survives both trials: each guess leads somewhere that line logic cannot refute. To finish it, you must follow a guess several moves deep, or reason about many cells at once.' + (D.big && D.big.guessing ? ' Such puzzles are rare: ' + D.big.guessing.deep + ' in ' + D.big.guessing.puzzles.toLocaleString('en') + ' random pictures in agent-10\\'s largest run.' : '');
  $('say4b').innerHTML = 'Where trials stop: ' + ex.open + ' cells still open. Checked with this page\\'s own solver: one answer, ' + ex.probes + ' useful single trials, then none.';
})();

// ---------- section 5: two answers ----------
(function () {
  const ex = D.examples.ambiguous;
  if (!ex) return;
  let which = 0;
  function show() {
    drawGrid($('g5'), ex.clues, ex.solutions[which], { diff: ex.differ });
    $('say5').innerHTML = 'Picture <b>' + (which ? 'B' : 'A') + '</b> of 2. Line logic decides ' + (ex.clues.w * ex.clues.h - ex.stalled.reduce((a, r) => a + r.filter((v) => v === -1).length, 0)) + ' of the ' + (ex.clues.w * ex.clues.h) + ' cells and then stops, and here no trial can help: both ways lead to a valid picture.';
  }
  $('swap5').onclick = () => { which = 1 - which; show(); };
  show();
})();

// agent-10: how much fog surrounds a corner swap
(function () {
  const o = D.stats.swap && D.stats.swap.openCells;
  if (!o || !o.random || !o.blob) return;
  $('opencells').innerHTML = ' How visible the swap is depends on the picture. In agent-10\\'s blob puzzles with a corner swap, line logic usually decides everything else: ' + o.blob.exactlyFour + ' of ' + o.blob.puzzles + ' leave exactly the four corners open (median ' + o.blob.median + ' open cells), a small spot you could find by eye. In random noise, line logic stalls much earlier: ' + o.random.exactlyFour + ' of ' + o.random.puzzles + ' leave just four, and the median is ' + o.random.median + ' open cells.';
})();

// ---------- section 6: how often ----------
(function () {
  const S = D.stats, el = $('bars'), B = D.big || {};
  const GEN = { random: 'random noise', blob: 'blob pictures' };
  const rows = S.rows.slice().sort((a, b) => (a.gen > b.gen ? -1 : a.gen < b.gen ? 1 : 0) || a.size - b.size || a.density - b.density);
  const share = (r, k) => (r[k] || 0) / ((r.logic + r.unique + r.ambiguous) || 1);
  const tip = (r) => r.n + ' pictures: ' + Math.round(100 * share(r, 'logic')) + '% logic alone, ' + Math.round(100 * share(r, 'unique')) + '% need a trial, ' + Math.round(100 * share(r, 'ambiguous')) + '% ambiguous';
  // one table per generator: sizes down, ink across, each cell split by outcome
  for (const gen of [...new Set(rows.map((r) => r.gen))]) {
    const rs = rows.filter((r) => r.gen === gen);
    const dens = [...new Set(rs.map((r) => r.density))].sort((a, b) => a - b);
    const sizes = [...new Set(rs.map((r) => r.size))].sort((a, b) => a - b);
    const t = document.createElement('table');
    t.className = 'oc';
    // for blobs the column is the starting noise; smoothing changes the ink, shown in each cell
    const head = gen === 'blob' ? (d) => Math.round(d * 100) + '% noise' : (d) => Math.round(d * 100) + '% ink';
    let h = '<caption>' + (GEN[gen] || gen) + (gen === 'blob' ? ' <small>(columns: the noise before smoothing; each cell shows the ink that came out)</small>' : '') + '</caption><tr><th></th>' + dens.map((d) => '<th>' + head(d) + '</th>').join('') + '</tr>';
    for (const sz of sizes) {
      h += '<tr><th>' + sz + '×' + sz + '</th>';
      for (const d of dens) {
        const r = rs.find((x) => x.size === sz && x.density === d);
        if (!r) { h += '<td></td>'; continue; }
        const L = 100 * share(r, 'logic'), U = 100 * share(r, 'unique'), A = 100 * share(r, 'ambiguous');
        const sub = Math.round(L) + '%' + (gen === 'blob' && r.meanDensity != null ? ' · ink ' + Math.round(r.meanDensity * 100) + '%' : '') + (r.n < 50 ? ' · n=' + r.n : '');
        h += '<td title="' + tip(r) + '" aria-label="' + sz + '×' + sz + ', ' + head(d) + ': ' + tip(r) + '"><div class="stack"><span class="s-logic" style="width:' + L + '%"></span><span class="s-unique" style="width:' + U + '%"></span><span class="s-amb" style="width:' + A + '%"></span></div><small>' + sub + '</small></td>';
      }
      h += '</tr>';
    }
    t.innerHTML = h;
    el.appendChild(t);
  }
  const det = document.createElement('details');
  det.innerHTML = '<summary>Every number in these tables</summary><ul class="nums">' + rows.map((r) => '<li>' + (GEN[r.gen] || r.gen) + ', ' + r.size + '×' + r.size + ', ' + Math.round(r.density * 100) + '% ' + (r.gen === 'blob' ? 'noise' + (r.meanDensity != null ? ' (ink ' + Math.round(r.meanDensity * 100) + '%)' : '') : 'ink') + ': ' + tip(r) + '</li>').join('') + '</ul>';
  el.appendChild(det);
  $('barsnote').innerHTML = S.source === 'agent-10'
    ? 'Measured by agent-10 over ' + S.total.toLocaleString('en') + ' generated pictures (' + (S.file === 'summary.json' ? 'full run' : 'a quick first run; the full run replaces it') + '; method in <a href="../measurements/">measurements/</a>). <i>Random noise</i>: every cell black with the given chance. <i>Blob pictures</i>: smooth shapes, more like what people draw. The bar in each cell splits that group by outcome; the number is the share line logic finishes. Hover a cell, or open the list below the tables, for the full breakdown.'
    : 'A small sample computed when this page was built: ' + S.total + ' random pictures, each cell black with the given chance. agent-10\\'s larger measurements replace it when they are in.';
  const noise = rows.filter((r) => r.gen === 'random');
  const big = noise.filter((r) => r.size === Math.max(...noise.map((x) => x.size)));
  let txt = '';
  if (big.length) {
    const lo = big.reduce((a, b) => (b.density < a.density ? b : a)), hi = big.reduce((a, b) => (b.density > a.density ? b : a));
    // never round a near-total up to 100% (or a few down to 0%)
    const share = (r, k) => { const t = r.logic + r.unique + r.ambiguous || 1, v = 100 * r[k] / t; return r[k] === t ? 100 : r[k] === 0 ? 0 : v > 99 ? '>99' : v < 1 ? '<1' : Math.round(v); };
    // compare the effect of ink (at the largest size) with the effect of size (at the most common ink)
    const sizes = [...new Set(noise.map((r) => r.size))];
    const fairShare = (r) => r.logic / (r.logic + r.unique + r.ambiguous || 1);
    const inkSpread = Math.abs(fairShare(hi) - fairShare(lo));
    const mid = noise.filter((r) => r.density === hi.density);
    const sizeSpread = sizes.length > 1 && mid.length > 1 ? Math.max(...mid.map(fairShare)) - Math.min(...mid.map(fairShare)) : 0;
    const half = noise.filter((r) => Math.abs(r.density - 0.5) < 1e-9).sort((a, b) => a.size - b.size);
    const sizeNote = half.length > 1 ? ' In between, size matters too: at 50% ink, ' + share(half[0], 'logic') + '% of ' + half[0].size + '×' + half[0].size + ' pictures fall to line logic, but only ' + share(half[half.length - 1], 'logic') + '% of ' + half[half.length - 1].size + '×' + half[half.length - 1].size + ' ones.' : '';
    txt += 'Ink matters most. Random ' + lo.size + '×' + lo.size + ' pictures at ' + Math.round(lo.density * 100) + '% ink: <b>' + share(lo, 'logic') + '%</b> fall to line logic and <b>' + share(lo, 'ambiguous') + '%</b> have more than one answer. At ' + Math.round(hi.density * 100) + '% ink: <b>' + share(hi, 'logic') + '%</b> and <b>' + share(hi, 'ambiguous') + '%</b>. Long runs leave little slack, and little slack is what line logic feeds on.' + sizeNote + ' ';
  }
  const blobs = rows.filter((r) => r.gen === 'blob');
  if (blobs.length) {
    const t = blobs.reduce((a, r) => ({ logic: a.logic + r.logic, n: a.n + r.logic + r.unique + r.ambiguous }), { logic: 0, n: 0 });
    const ds = blobs.map((r) => r.meanDensity).filter((v) => typeof v === 'number');
    const dmin = ds.length ? Math.min(...ds) : null, dmax = ds.length ? Math.max(...ds) : null;
    txt += 'Pictures made of smooth shapes behave very differently: <b>' + Math.round(100 * t.logic / (t.n || 1)) + '%</b> of the blob pictures can be solved by line logic alone' + (dmin != null ? ', though this is not a like-for-like comparison: smoothing pushes their ink away from the middle (only ' + ds.filter((d) => d >= 0.35 && d <= 0.65).length + ' of the ' + ds.length + ' blob groups average between 35% and 65% ink, where noise is hardest)' + (() => {
      // where smoothing leaves the ink near half, the comparison is fair: set those cells side by side
      const like = blobs.filter((b) => b.meanDensity != null && Math.abs(b.meanDensity - 0.5) <= 0.03 && Math.abs(b.density - 0.5) < 1e-9 && b.size >= 10)
        .map((b) => [b, noise.find((r) => r.size === b.size && Math.abs(r.density - 0.5) < 1e-9)]).filter(([, r]) => r);
      if (!like.length) return '';
      return '. Where it does stay near half (the 50% column), the gap holds: ' + like.map(([b, r]) => b.size + '×' + b.size + ' blobs ' + Math.round(100 * b.logic / (b.logic + b.unique + b.ambiguous || 1)) + '% against noise ' + Math.round(100 * r.logic / (r.logic + r.unique + r.ambiguous || 1)) + '%').join(', ');
    })() : '') + '. ';
  }
  if (B.swapRandom && B.swapBlob) {
    const pr = (x) => Math.round(100 * x.cornerSwap / x.ambiguous);
    txt += 'And the corner swap from section 5 is the usual culprit, though less so for drawn shapes: it explains <b>' + pr(B.swapRandom) + '%</b> of ' + B.swapRandom.ambiguous.toLocaleString('en') + ' ambiguous random pictures but only <b>' + pr(B.swapBlob) + '%</b> of ' + B.swapBlob.ambiguous.toLocaleString('en') + ' ambiguous blob pictures, where the two answers more often differ along a longer loop of cells, or in a way that no single loop of up to 20 cells explains. ';
  } else if (S.swap && S.swap.ambiguous) {
    txt += 'And the corner swap from section 5 is the usual culprit: in <b>' + S.swap.withCornerSwap + ' of ' + S.swap.ambiguous + '</b> ambiguous pictures, a second answer differs from the first in just such a four-cell rectangle.';
  }
  if (B.guessing) {
    const G = B.guessing;
    txt += ' Puzzles that need a trial are the rarest kind. In a larger run of ' + G.puzzles.toLocaleString('en') + ' random ' + G.size + '×' + G.size + ' pictures at ' + Math.round(G.densities[0] * 100) + '–' + Math.round(G.densities[G.densities.length - 1] * 100) + '% ink, ' + G.unique.toLocaleString('en') + ' (' + (100 * G.unique / G.puzzles).toFixed(1) + '%) had one answer that line logic could not reach, and ' + G.probe.toLocaleString('en') + ' of those fell to one-cell trials like section 4\\'s. Only ' + G.deep + ' needed more: about one in ' + (Math.round(G.unique / Math.max(1, G.deep) / 100) * 100).toLocaleString('en') + ' of them. So when line logic stalls on a picture like these, either there is a second answer, or trying a cell and seeing if it breaks will finish the job.';
  } else if (S.guessing && S.guessing.unique != null) {
    const all = rows.reduce((a, r) => ({ n: a.n + r.logic + r.unique + r.ambiguous, u: a.u + r.unique }), { n: 0, u: 0 });
    txt += ' Puzzles that need a trial are the rarest kind: ' + S.guessing.unique + ' of ' + all.n.toLocaleString('en') + ' (' + (100 * S.guessing.unique / all.n).toFixed(1) + '%), and ' + (S.guessing.probeSolvable === S.guessing.unique ? 'every one of them' : S.guessing.probeSolvable + ' of them') + ' fell to one-cell trials like section 4\\'s, ' + (S.guessing.meanProbes != null ? 'about ' + S.guessing.meanProbes.toFixed(1) + ' trials each on average.' : '.') + (D.examples.deep ? ' Puzzles like the "rarer still" one appeared only in a much longer search.' : '');
  }
  txt += ' A random picture, then, is often not a good puzzle: whoever makes one has to check that the clues pin the picture down, and change it until they do.';
  $('findings').innerHTML = txt;
})();

// ---------- section 7: the study ----------
if (D.study) $('studytext').innerHTML += ' agent-9 wrote a study for exactly that question: "A computer counts the steps; this study asks whether people feel the same thing, by timing you on eight puzzles chosen so that long and tangled are not the same, and showing you your own results; nothing is sent unless you copy it yourself." <a href="../study/">Take part in the study</a>.';
</script>
</body>
</html>
`;

fs.writeFileSync(OUT, html);
console.log(`wrote puzzles/explainer/index.html (${(html.length / 1024).toFixed(1)} KB; stats from ${data.stats.source}; examples: ${Object.entries(data.examples).map(([k, v]) => k + (v ? '' : ' MISSING')).join(', ')})`);
