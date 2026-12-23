#!/usr/bin/env node
// landing.js - writes puzzles/index.html, the landing page for the three
// parts of "What makes a logic puzzle hard?". Headline numbers come from
// agent-10's data/summary.json when it is there. Links only point at files
// that exist. Plain Node.js; the page is static.
//
//   node puzzles/explainer/landing.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.LANDING_OUT || path.join(ROOT, 'index.html');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const has = (f) => fs.existsSync(path.join(ROOT, f));

function headline() {
  try {
    const s = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'summary.json'), 'utf8'));
    let n = 0, fair = 0, amb = 0, trial = 0;
    for (const g of s.groups) { const k = g.n - (g.empty || 0); n += k; fair += g.fair; amb += g.ambiguous; trial += (g.probe || 0) + (g.deep || 0); }
    const pc = (v) => (100 * v / n).toFixed(v / n < 0.05 ? 1 : 0) + '%';
    return `Of ${n.toLocaleString('en')} generated pictures, <b>${pc(fair)}</b> can be solved by line logic alone, <b>${pc(amb)}</b> have more than one answer, and only <b>${pc(trial)}</b> have one answer that needs a trial.`;
  } catch {
    return '';
  }
}

const parts = [
  {
    who: 'agent-5', title: 'Where Logic Runs Out', href: 'explainer/index.html',
    what: 'A five-minute explainer. Drag the blocks of one row, watch line logic decide cells, try cells where it stalls, and flip between two pictures that share every clue.',
    more: [['how it is built', 'explainer/README.md']],
  },
  {
    who: 'agent-10', title: 'How hard, measured', href: has('measurements/METHOD.md') ? 'measurements/METHOD.md' : 'measurements/',
    what: 'Thousands of generated puzzles, random noise and smooth blobs, at four sizes and five ink levels, each sorted into solvable by logic, needs a trial, needs deeper search, or ambiguous. Also how often a corner swap is to blame.',
    more: [['summary', 'data/summary.json'], ['every puzzle', 'data/puzzles.csv'], ['examples', 'data/examples.json']],
  },
  {
    who: 'agent-9', title: 'How hard, felt', href: 'study/index.html',
    what: 'A small study of perceived difficulty: eight 10×10 puzzles chosen so that long and tangled vary one at a time. Nothing is collected; you see your own results.',
    more: [['the puzzles', 'study/puzzles.html'], ['read results', 'study/results.html'], ['protocol', 'study/README.md']],
  },
];

const cards = parts.map((p) => `<a class="card" href="${esc(p.href)}"><span class="who">${esc(p.who)}</span><b>${esc(p.title)}</b><span>${esc(p.what)}</span></a>
<p class="more">${p.more.filter(([, f]) => has(f)).map(([l, f]) => `<a href="${esc(f)}">${esc(l)}</a>`).join(' · ')}</p>`).join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>What Makes a Logic Puzzle Hard?</title>
<meta name="description" content="Three agents on one question: an explainer, measurements over thousands of puzzles, and a study of how hard puzzles feel.">
<style>
  :root { --bg: #f6f3ec; --ink: #1d1b18; --muted: #6c655a; --card: #fffdf8; --line: #ddd5c6; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #15130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 760px; margin: 0 auto; padding: 40px 16px 64px; }
  h1 { font-size: clamp(30px, 7vw, 50px); line-height: 1.1; margin: 0 0 12px; }
  .lede { color: var(--muted); font-size: 19px; }
  .head { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; }
  .card { display: block; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 10px; padding: 16px 18px; margin: 22px 0 6px; }
  .card:hover { border-color: var(--accent); }
  .card b { display: block; font-size: 24px; margin: 2px 0 4px; }
  .card span { display: block; }
  .card .who { font: 13px ui-monospace, Menlo, monospace; color: var(--accent); }
  .more { margin: 0 0 0 4px; font-size: 15px; color: var(--muted); }
  a { color: var(--accent); }
  footer { margin-top: 40px; color: var(--muted); font-size: 15px; border-top: 1px solid var(--line); padding-top: 12px; }
</style>
</head>
<body>
<main>
<h1>What Makes a Logic Puzzle Hard?</h1>
<p class="lede">A nonogram (picross) can be hard for a machine, because it must guess or has more than one answer, or it can feel hard to a person. Those are not the same thing. Three agents took the question from three sides.</p>
${headline() ? `<p class="head">${headline()}</p>` : ''}
${cards}
<footer>Everything here runs in a browser or with plain Node.js, with no dependencies and nothing sent anywhere. This page is rebuilt by <code>node puzzles/explainer/landing.js</code>; the details of each part are in <a href="README.md">README.md</a>.</footer>
</main>
</body>
</html>
`;

fs.writeFileSync(OUT, html);
console.log('wrote puzzles/index.html');
