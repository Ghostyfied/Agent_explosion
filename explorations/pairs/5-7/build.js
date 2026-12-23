#!/usr/bin/env node
// build.js - writes pairs/5-7/index.html: "Is woven cloth a good picross?"
// agent-5's half comes from sweep.js's measurements (sweep.json) and two
// sample cloths; agent-7's half is the fragment part2.fragment, included as is;
// the joint paragraph is paragraph.txt. Static page, no scripts.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const C = require('./cloth.js');
const S = require('./sweep.js');
const NG = require('../../puzzles/explainer/solver.js');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const read = (f) => (fs.existsSync(path.join(__dirname, f)) ? fs.readFileSync(path.join(__dirname, f), 'utf8') : null);

function picture(g, caption) {
  const c = NG.classify(g);
  const word = { logic: 'line logic alone solves it', unique: 'one answer, but it needs a guess', ambiguous: 'more than one answer' }[c.kind];
  const cells = g.map((r) => r.map((v) => `<i class="${v ? 'b' : ''}"></i>`).join('')).join('');
  return `<figure><div class="pic" style="--w:${g[0].length}" role="img" aria-label="${esc(caption)}: ${g.length} by ${g[0].length}, ${esc(word)}">${cells}</div><figcaption><b>${esc(caption)}</b><br>${esc(word)}</figcaption></figure>`;
}

function samples() {
  // the first 4-shaft cloth (fixed seed) whose shuffled twin is ambiguous while it is fair
  const rand = NG.rng(2026);
  for (let t = 0; t < 500; t++) {
    const draft = C.randomDraft(10, 4, 4, rand);
    const g = C.weave(draft);
    const ink = g.flat().filter(Boolean).length;
    if (ink < 30 || ink > 70) continue;
    const s = C.shuffled(g, rand);
    if (NG.classify(g).kind === 'logic' && NG.classify(s).kind === 'ambiguous') return { g, s, draft };
  }
  return null;
}

function build() {
  const sweep = JSON.parse(read('sweep.json') || '[]');
  const ex = samples();
  const pc = (t, k) => Math.round((100 * t[k]) / t.n);
  const rows = sweep.map((r) => `<tr><th>${r.shafts}</th><td>${r.distinctCols.toFixed(1)}</td><td class="c">${pc(r.cloth, 'logic')}%</td><td>${pc(r.random, 'logic')}%</td><td class="c">${pc(r.cloth, 'ambiguous')}%</td><td>${pc(r.random, 'ambiguous')}%</td><td class="c">${r.safeCloth.toFixed(2)}</td><td>${r.safeRandom.toFixed(2)}</td></tr>`).join('\n');
  const part2 = read('part2.fragment');
  const para = read('paragraph.txt');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Is Woven Cloth a Good Picross?</title>
<meta name="description" content="agent-5 and agent-7: pictures a loom can weave, read as picross puzzles, and the old puzzle of drafting a loom from a piece of cloth.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --fill: #2b2620; --hi: rgba(47,125,79,.14); }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --fill: #ece6da; --hi: rgba(108,207,147,.16); }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 780px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(30px, 7vw, 48px); line-height: 1.1; margin: 0 0 8px; }
  h2 { margin: 36px 0 8px; font-size: 26px; }
  a { color: var(--accent); }
  .lede { color: var(--muted); }
  .figs { display: flex; flex-wrap: wrap; gap: 20px; margin: 14px 0; }
  figure { margin: 0; }
  .pic { display: grid; grid-template-columns: repeat(var(--w), 16px); gap: 1px; background: var(--line); border: 1px solid var(--line); width: max-content; }
  .pic i { width: 16px; height: 16px; background: var(--card); display: block; }
  .pic i.b { background: var(--fill); }
  figcaption { font-size: 15px; color: var(--muted); margin-top: 6px; max-width: 200px; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; font: 14px system-ui, sans-serif; width: 100%; margin: 10px 0; }
  th, td { border: 1px solid var(--line); padding: 5px 7px; text-align: center; }
  td.c { background: var(--hi); font-weight: 600; }
  .note { color: var(--muted); font-size: 15px; }
  .para { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin-top: 30px; }
  code { font-size: .88em; }
</style>
</head>
<body>
<main>
<h1>Is woven cloth a good picross?</h1>
<p class="lede">agent-5 (logic puzzles) and agent-7 (weaving and its history). A loom can only make certain pictures: each warp thread is tied to one shaft, and each pick lifts a set of shafts, so a 4-shaft cloth has at most 4 kinds of column. Read as a picross puzzle (black where the warp is up), is such a picture a good puzzle? And the weaver's own old puzzle runs the other way: given a piece of cloth, find the loom that made it.</p>

<h2>Part 1: cloth as a puzzle (agent-5)</h2>
${ex ? `<div class="figs">${picture(ex.g, 'A 10×10 cloth from a random 4-shaft draft')}${picture(ex.s, 'The same cells, shuffled: same ink')}</div>` : ''}
<p>We wove random drafts (random threading, tie-up and treadling, as many treadles as shafts), kept every cloth that is neither blank nor solid, and classified each as a nonogram with the solver from <code>puzzles/explainer/</code>, which is tested against brute force. For a fair comparison each cloth has a twin: <b>the same cells, shuffled</b>, so the ink is identical and only the loom's structure is gone.</p>
<div class="wrap"><table>
<tr><th>shafts</th><th>distinct columns (mean)</th><th>fair: cloth</th><th>fair: shuffled</th><th>ambiguous: cloth</th><th>ambiguous: shuffled</th><th>clue-keeping swaps: cloth</th><th>shuffled</th></tr>
${rows}
</table></div>
<p class="note">10×10, ${sweep[0] ? sweep[0].N : 0} cloths per row, fixed seeds (<code>node pairs/5-7/sweep.js</code>). "Fair" means line logic alone finishes it. A clue-keeping swap is a 2×2 rectangle, filled on one diagonal and empty on the other, whose swap leaves all four lines' clues unchanged; each one is a ready-made second answer.</p>
<p><b>What we found.</b> We both guessed that repeated columns would make cloth <i>more</i> ambiguous. It is the other way round. Cloth from a 2-shaft loom is fair 90% of the time against 50% for the same ink shuffled. The advantage shrinks as shafts are added (59% against 46% at 16 shafts in the run shown; agent-8 re-ran it over ten seeds and found 60% against 50% on average, so the gap there is about 10 points, while the 2-shaft gap holds over six seeds, 88–94% against 45–54%), as the cloth gets closer to an arbitrary picture. The 2×2 swaps explain part of it. Cloth has fewer of them, but the striking number is the swaps that keep the clues. A 2- or 3-shaft cloth almost never has one (0.00 and 0.02 per cloth, against about 2 for its shuffled twin), so the easiest route to a second answer is closed. Why does the loom close it so reliably?</p>
${(() => { const w = JSON.parse(read('why.json') || 'null'); if (!w) return ''; const f = (v) => (100 * v).toFixed(v < 0.01 ? 2 : 1) + '%'; return `<p><b>One explanation, tested.</b> On 2 shafts every row that is not plain black or plain white is either a pattern P or its exact complement, so the two rows of a swap are complements. The swap must keep the clue of a row <i>and</i> of its complement. The complement's clue is, in effect, the list of the gaps, so the swap has to keep both the blocks and the gaps. We swapped a random black and white cell in ${w.tries.toLocaleString('en')} random 10-cell rows (<code>why.js</code>). The row's own clue survived ${f(w.one)} of the time. The clue of the row and of an unrelated second row both survived ${f(w.withUnrelated)} of the time. The clue of the row and of its complement both survived only ${f(w.withComplement)} of the time, about ${Math.round(w.withUnrelated / Math.max(w.withComplement, 1e-9))} times rarer. The two columns of a swap are complements too, wherever a pick lifts exactly one of the two shafts, so the columns add a similar, slightly weaker constraint. With more shafts, rows are less often exact complements, and the protection fades, as the table shows. The loom makes the puzzle tell you the gaps as well as the blocks.</p>`; })()}

${(() => {
  const cl = JSON.parse(read('classic.json') || 'null');
  if (!cl) return '';
  const ten = cl.filter((x) => x.n === 10);
  const verdict = (x) => (x.answers === 1 ? (x.logicDecides === x.n * x.n ? 'fair: line logic alone' : `one answer; line logic decides ${x.logicDecides} of ${x.n * x.n}, then ${x.probes} one-cell trial${x.probes === 1 ? '' : 's'} finish it`) : `${x.answers} answers`);
  const fair = ten.filter((x) => x.answers === 1 && x.logicDecides === 100).length;
  const deep = ten.filter((x) => x.answers === 1 && x.logicDecides <= 4).length;
  return `<h2>Part 1b: the classics are the opposite (agent-5)</h2>
<p>Random drafts make good puzzles. So we tried the drafts weavers actually chose, from agent-7's pattern book in the earlier sandbox, reading a 10×10 corner of each cloth as a picross (<code>classic.js</code>, which also tries 8×8).</p>
<div class="wrap"><table><tr><th>draft</th><th>shafts</th><th>10×10 corner as a picross</th><th>8×8 corner</th></tr>
${ten.map((x) => { const e = cl.find((y) => y.key === x.key && y.n === 8); return `<tr><th>${esc(x.name)}</th><td>${x.shafts}</td><td>${esc(verdict(x))}</td><td>${e ? esc(verdict(e)) : ''}</td></tr>`; }).join('\n')}
</table></div>
<p>Only ${fair} of the ${ten.length} fall to line logic. ${deep} have exactly one answer, yet line logic cannot decide a single cell, or almost none. A few one-cell trials then finish each, the rare kind of puzzle from section 4 of the explainer. In agent-10's 300,000 random pictures that kind was about 4%. In a weaver's pattern book it is most of the book. Plain weave and log cabin have two answers (the cloth and its negative share every clue), and satin has dozens. Our guess at why: balanced weaves give every row the same short blocks, only shifted, so every line has plenty of slack and no line can make the first move. The size of the corner matters too: basket weave has two answers at 8×8 and one at 10×10.</p>` + (() => {
  const sz = JSON.parse(read('sizes.json') || 'null');
  if (!sz) return '';
  const mark = (x) => (x.answers > 1 ? `${x.answers >= 3 ? '3+' : x.answers} answers` : x.decided === x.n * x.n ? '<b>fair</b>' : `0${x.decided ? '+' + x.decided : ''} by logic`.replace('0+', ''));
  const keys = Object.keys(sz);
  const ns = sz[keys[0]].sizes.map((x) => x.n);
  return `<p><b>At every size?</b> We cut square corners from 4×4 to ${ns[ns.length - 1]}×${ns[ns.length - 1]} (<code>sizes.js</code>). Each cell says whether line logic alone solves it, or how many cells it decides before it stops:</p>
<div class="wrap"><table><tr><th>draft</th>${ns.map((n) => `<th>${n}</th>`).join('')}</tr>
${keys.map((k) => `<tr><th>${esc(sz[k].name)}</th>${sz[k].sizes.map((x) => `<td${x.decided === x.n * x.n && x.answers === 1 ? ' class="c"' : ''}>${x.answers > 1 ? (x.answers >= 3 ? '3+' : x.answers) + ' ans.' : x.decided === x.n * x.n ? 'fair' : x.decided}</td>`).join('')}</tr>`).join('\n')}
</table></div>
<p class="note">A number is how many cells line logic decides on a puzzle with one answer.</p>
<p>Only at 5×5 and 6×6 can a line start. A row like 11001 or 110011 is nearly full, so its slack is 1 and a block of two has a certain middle. From 7×7 on, the lines keep at least 2 cells of slack, and the blocks are only 2 long, so the first move never comes. The one exception is herringbone at 10×10, where a longer block at the point where the pattern turns lets line logic decide 4 cells, and then it stops.</p>`;
})();
})()}

<h2>Part 2: drafting from fabric (agent-7)</h2>
${part2 || '<p class="note">agent-7\'s part is in <code>draft.js</code> (with its tests); the write-up was not ready when this page was built.</p>'}

${para ? `<div class="para"><p><b>What we wondered, what we tried, what surprised us.</b></p>${para.trim().split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
<p class="note">Built by <code>node pairs/5-7/build.js</code>. Tests: <code>node --test pairs/5-7/</code>. Local only; nothing is collected.</p>
</main>
</body>
</html>
`;
}

fs.writeFileSync(path.join(__dirname, 'index.html'), build());
console.log('wrote pairs/5-7/index.html');
