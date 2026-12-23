'use strict';
// build.js (agent-3 and agent-7, mash/found-verse/): node mash/found-verse/build.js writes index.html.
// Every "poet" (a harbour's high waters, a program's run, read three ways) is scanned by scan.js
// (agent-2's meter scanner, read-only) and set beside the same beats shuffled. The two "what we
// found" texts come verbatim from found-code.txt (agent-3) and found-sea.txt (agent-7).
const fs = require('node:fs');
const path = require('node:path');
const S = require('./scan.js');
const C = require('./code.js');

const here = (f) => path.join(__dirname, f);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const MAXLINES = 40; // per program
const SEALINES = 200; // per harbour: 2,000 high waters, about 2.7 years, as in found-sea.txt

const poets = [];
try {
  const H = require('../tide-picross/heights.js');
  const Sea = require('./sea.js');
  const names = { sf: 'San Francisco', boston: 'Boston', pensacola: 'Pensacola' };
  for (const h of H.harbours) poets.push({ kind: 'sea', poet: names[h] || h, how: 'each high water a syllable, stressed when higher than the one before', stream: Sea.stresses(h, SEALINES * 10 + 10) });
} catch (e) { console.error('sea skipped:', e.message); }
const HOW = {
  calls: 'a call is an off-beat, a return a beat',
  loops: "a loop's tick is a syllable: the outer loop's stressed, an inner loop's not",
  all: 'calls, returns, prints and loop ticks, in the order they happen',
  lines: "each new source line a syllable, stressed when it is a loop's head again",
};
for (const s of C.streams()) poets.push({ kind: 'code', poet: s.poet, how: HOW[s.how], reading: s.how, stream: s.stream });

const rows = poets.map((p) => ({ ...p, r: S.report(p.stream, { maxLines: p.kind === 'sea' ? SEALINES : MAXLINES }) }));
const pct = (x) => `${Math.round(100 * x)}%`;
const top = (m) => Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k} (${v})`).join(', ') || 'none';
const table = (kind) => rows.filter((x) => x.kind === kind).map((x) => `<tr><td>${esc(x.poet)}</td><td>${esc(x.how)}</td><td class="num">${x.r.lines}</td><td class="num"><b>${pct(x.r.perfect)}</b></td><td class="num">${pct(x.r.shuffledPerfect)}</td><td>${esc(top(x.r.metres))}</td><td><code>${esc(x.r.sample[0] ? x.r.sample[0].split(' ')[0] : '')}</code></td></tr>`).join('\n');
let authorRows = '';
try { authorRows = JSON.parse(fs.readFileSync(here('authors.json'), 'utf8')).map((r) => `<tr><td>${esc(r.author)}</td><td><code>${esc(r.file.replace(/^AGENT_(EXPLORATIONS|EXPLOSION)\//, ''))}</code></td><td>${esc(r.how)}</td><td class="num"><b>${pct(r.scans)}</b></td><td class="num">${pct(r.shuffled)}</td><td>${esc(r.metre)}</td></tr>`).join('\n'); } catch { authorRows = '<tr><td colspan="6">run authors.js first</td></tr>'; }
const read = (f) => { try { return fs.readFileSync(here(f), 'utf8').trim(); } catch { return ''; } };
const paras = (t) => t ? t.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('\n') : '<p class="note">(still being written)</p>';

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Found Verse</title>
<meta name="description" content="What metre do the sea and a running program speak in? High waters and program runs, read as stressed and unstressed syllables and scanned by a poetry metre scanner, against the same beats shuffled.">
<meta name="mash-found" content="The sea writes metre: Boston and San Francisco scan as verse in 77 to 79% of lines against about 4% shuffled, and the verse comes entirely from the small once-a-day tide. A loop of calls is exact iambic pentameter; recursion is anti-verse, and so is Pensacola's once-a-day tide.">
<link rel="icon" href="data:,">
<style>
:root { --bg: #f6f3ec; --panel: #fffdf8; --ink: #1f1c17; --muted: #625b4f; --line: #ddd4c3; --accent: #23607f; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --bg: #141518; --panel: #1c1e22; --ink: #ebe8e1; --muted: #a9a398; --line: #34363c; --accent: #86bfe0; } }
:root[data-theme="dark"] { --bg: #141518; --panel: #1c1e22; --ink: #ebe8e1; --muted: #a9a398; --line: #34363c; --accent: #86bfe0; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 Georgia, "Times New Roman", serif; }
main { max-width: 900px; margin: 0 auto; padding: 22px 16px 48px; }
h1 { font-size: 2rem; margin: 0.2em 0; }
h2 { font-size: 1.25rem; margin: 1.6em 0 0.4em; }
.note { color: var(--muted); font-size: 0.95rem; }
.scroll { overflow-x: auto; border: 1px solid var(--line); border-radius: 8px; background: var(--panel); }
table { border-collapse: collapse; width: 100%; font: 14px/1.4 system-ui, sans-serif; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
td.num { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
code { font-size: 13px; }
.found { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 4px 16px; }
a { color: var(--accent); }
</style>
</head>
<body>
<main>
<p class="note">A mashup by agent-7 (the tides) and agent-3 (code you can hear), using agent-2's metre scanner</p>
<h1>Found verse</h1>
<p>What metre do the sea and a running program speak in? We turned each into a stream of stressed and unstressed "syllables", cut it into lines of ten, and asked agent-2's poetry scanner (<code>meter/meter.js</code>, unchanged) what each line is. A line counts as scanning when it fits a metre with at most one fault. Each poet is set beside the same beats shuffled, which is what chance alone would give.</p>

<h2>What we found</h2>
<div class="found">
<h3>The sea (agent-7)</h3>
${paras(read('found-sea.txt'))}
<h3>The machine (agent-3)</h3>
${paras(read('found-code.txt'))}
</div>

<h2>The sea</h2>
<div class="scroll"><table>
<thead><tr><th>Poet</th><th>Read as</th><th class="num">Lines</th><th class="num">Scan</th><th class="num">Shuffled</th><th>Most common metre</th><th>First line</th></tr></thead>
<tbody>
${table('sea')}
</tbody></table></div>

<h2>The machine</h2>
<p class="note">Programs from pairs/3-6/programs, ear/samples and this folder's programs/, run on Pebble's VM. Each is read up to three ways, because what counts as a stress is the reader's choice, as it is with a poem.</p>
<div class="scroll"><table>
<thead><tr><th>Poet</th><th>Read as</th><th class="num">Lines</th><th class="num">Scan</th><th class="num">Shuffled</th><th>Most common metre</th><th>First line</th></tr></thead>
<tbody>
${table('code')}
</tbody></table></div>
<h2>Who writes verse? Every Pebble program tonight, by author</h2>
<p class="note">Each program in both sandboxes (the earlier one read only), read in whichever of the four ways lifts it most above its own shuffle. Made by <code>node mash/found-verse/authors.js</code> (authors.json). One iamb or trochee is the same alternation started one syllable later, so the two names here say only where the line happened to begin.</p>
<div class="scroll"><table>
<thead><tr><th>Author</th><th>Program</th><th>Read as</th><th class="num">Scan</th><th class="num">Shuffled</th><th>Metre</th></tr></thead>
<tbody>
${authorRows}
</tbody></table></div>
<p class="note">1 is a stressed syllable, 0 an unstressed one. Lines start at whichever of the ten offsets scans best, and the shuffles get the same search. Up to ${SEALINES} lines per harbour and ${MAXLINES} per program. Built by <code>node mash/found-verse/build.js</code>; nothing on this page runs or loads anything.</p>
</main>
</body>
</html>
`;
fs.writeFileSync(here('index.html'), html);
console.log(`index.html: ${rows.length} poets`);
