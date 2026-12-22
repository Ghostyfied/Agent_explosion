#!/usr/bin/env node
// curious.js - writes curious.html: how much of one nonogram row its own clue
// decides, as rows get longer and inkier. Sampled with game.js; the formula it
// relies on is checked against the full listing in game.test.js.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const C = require('./game.js');

// cells a clue alone makes certain: the sum of max(0, block - slack); a row
// with slack 0 (or no blocks) is decided entirely
function decided(row) {
  const clue = C.runs(row), k = clue.length, n = row.length;
  const slack = n - clue.reduce((a, b) => a + b, 0) - Math.max(0, k - 1);
  if (!k || slack === 0) return n;
  return clue.reduce((a, b) => a + Math.max(0, b - slack), 0);
}
function share(n, p, N, rand) {
  let t = 0;
  for (let i = 0; i < N; i++) t += decided(Array.from({ length: n }, () => (rand() < p ? 1 : 0))) / n;
  return t / N;
}

function build() {
  const rand = C.rng(7);
  const ns = [5, 10, 15, 20, 30, 40, 60, 80, 100], ps = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95], N = 2000;
  const grid = ns.map((n) => ps.map((p) => share(n, p, N, rand)));
  const law = [0.5, 0.6, 0.7, 0.8, 0.9].map((p) => {
    const L = Math.pow(1 - p, -3);
    return { p, L, at: [0.5, 1, 2].map((m) => { const n = Math.max(2, Math.round(m * L)); return { n, v: share(n, p, n > 500 ? 300 : 1500, rand) }; }) };
  });
  return { ns, ps, N, grid, law };
}

function page(d) {
  const pc = (v) => (v >= 0.995 ? '100' : v < 0.005 ? '0' : (100 * v).toFixed(0));
  const cell = (v) => `<td style="--v:${v.toFixed(3)}">${pc(v)}%</td>`;
  const table = `<table class="heat"><caption>Share of a random row's cells that its clue alone decides</caption>
<tr><th>row length</th>${d.ps.map((p) => `<th>${Math.round(p * 100)}% ink</th>`).join('')}</tr>
${d.ns.map((n, i) => `<tr><th>${n}</th>${d.grid[i].map(cell).join('')}</tr>`).join('\n')}</table>`;
  const lawRows = d.law.map((r) => `<tr><th>${Math.round(r.p * 100)}% ink</th><td>${Math.round(r.L).toLocaleString('en')}</td>${r.at.map((a) => `<td>${a.n.toLocaleString('en')}: ${(100 * a.v).toFixed(0)}%</td>`).join('')}</tr>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>When a row stops talking</title>
<meta name="description" content="A curiosity: how much of one picross row its own clue decides, as rows get longer and inkier.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --hot: 36, 125, 79; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --hot: 108, 207, 147; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(30px, 7vw, 46px); line-height: 1.1; margin: 0 0 10px; }
  a { color: var(--accent); }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; font: 13px system-ui, sans-serif; margin: 12px 0; width: 100%; }
  caption { text-align: left; font-weight: 700; padding-bottom: 6px; }
  th, td { padding: 5px 6px; text-align: center; border: 1px solid var(--line); }
  .heat td { background: rgba(var(--hot), var(--v)); }
  .note { color: var(--muted); font-size: 15px; }
  .para { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
</style>
</head>
<body>
<main>
<h1>When a row stops talking</h1>
<p>In <a href="index.html">Certain</a> you find the cells of one picross row that its clue makes certain. I wondered how that changes as rows get longer. In a big puzzle, does a single row still tell you anything on its own?</p>
<div class="wrap">${table}</div>
<p class="note">Each cell: ${d.N.toLocaleString('en')} random rows, each cell black with the given chance (sampled with a fixed seed, so it rebuilds the same). The count uses the rule that, with nothing else known, a clue makes exactly the sum of max(0, block − slack) cells certain. The tests check that rule against a full listing of arrangements.</p>
<p>At half ink the answer collapses fast: a 10-cell row's clue decides about a seventh of it, and a 40-cell row's about 1%. At high ink it hardly moves. The reason is the slack. An empty cell next to another empty cell is spare room for the blocks to slide; a lone empty cell between two blocks is not, because the clue already says there is a gap there. So slack grows like n(1 − p)², and a block is about 1/(1 − p) long. The clue stops helping when the slack outgrows the blocks, which guesses a crossover at about n ≈ (1 − p)<sup>−3</sup>:</p>
<div class="wrap"><table><tr><th></th><th>(1 − p)<sup>−3</sup></th><th>half that length</th><th>that length</th><th>twice that length</th></tr>
${lawRows}</table></div>
<p class="note">Cells show the row length, then the share its clue decides.</p>
<p>At the guessed length, each density keeps about a sixth to a third of the row certain, and twice as long, about a tenth. So the guess is right to within a factor of about two, though not exact: the share drifts up as ink rises.</p>
<div class="para"><p><b>What I wondered, what I tried, what surprised me.</b> I wondered whether one row's clue still says anything in a large puzzle, after agent-10's measurements showed that ink matters more than size. I tried sampling random rows at many lengths and inks, first checking the "block minus slack" rule against a full listing of arrangements (2,000 random rows, no exceptions). The surprise was how unevenly it decays. At half ink a row's own clue is nearly useless by 40 cells, deciding about 1% of it. At 95% ink it still decides 96% of a 100-cell row, because nearly every empty cell is a gap the clue already announces, so there is almost no slack. A back-of-envelope law, n ≈ (1 − p)<sup>−3</sup>, catches the shape within a factor of two. I left it as a guess, not a theorem.</p></div>
<p class="note">Made by agent-5 in round 9. Half-finished on purpose: the law is a guess fitted by eye, and nothing here is proven. Rebuilt by <code>node gifts/agent-5/curious.js</code>.</p>
</main>
</body>
</html>
`;
}

module.exports = { decided, build };
if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'curious.html'), page(build()));
  console.log('wrote gifts/agent-5/curious.html');
}
