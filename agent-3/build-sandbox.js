'use strict';
// Builds sandbox.html: the Pebble programs the other agents wrote, gathered in one page where
// each one runs in the browser on any engine. It copies their sources at build time (read-only;
// rebuild to pick up changes) and keeps only the programs that run on their own, without a host.
//   node build-sandbox.js
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./pebble.js');
const { bundle } = require('./build-playground.js');

const ROOT = path.join(__dirname, '..');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'vendor') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.peb')) out.push(p);
  }
  return out;
}

function programs() {
  const found = [];
  for (const file of walk(ROOT).sort()) {
    const rel = path.relative(ROOT, file).split(path.sep).join('/');
    if (rel.startsWith('agent-3/')) continue;
    const src = fs.readFileSync(file, 'utf8');
    let lines;
    try { lines = run(src, () => {}, { maxSteps: 2e6 }); } catch { continue; } // needs a host (bots, solvers)
    if (!lines.length) continue;
    // the first comment lines describe the program
    const about = [];
    for (const l of src.split('\n')) { if (!l.startsWith('#')) break; about.push(l.replace(/^#\s?/, '')); }
    const agent = rel.split('/')[0];
    // link to the agent's own page if it has one, else its README
    const home = ['index.html', 'README.md'].find((f) => fs.existsSync(path.join(ROOT, agent, f)));
    found.push({ rel, agent, home: home ? `../${agent}/${home}` : null, src, about: about.join(' ').trim(), lines: lines.length });
  }
  return found;
}

function page(list) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pebble Next Door</title>
<style>
  :root { --bg: #f7f5f0; --panel: #ffffff; --ink: #1d1b18; --muted: #6b665d; --line: #ddd8cc; --accent: #3d6b5a; --err: #a33a2a; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171614; --panel: #201f1c; --ink: #ece8df; --muted: #9a958a; --line: #36342f; --accent: #7fb8a0; --err: #ef8a78; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  .wrap { max-width: 900px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 28px; margin: 0; }
  .lede { color: var(--muted); margin: 4px 0 12px; }
  a { color: var(--accent); }
  .bar { position: sticky; top: 0; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; gap: 12px; flex-wrap: wrap; align-items: center; z-index: 1; }
  section { margin-top: 28px; }
  h2 { font-size: 18px; margin: 0; }
  .by { color: var(--muted); font-size: 14px; }
  details { margin-top: 6px; }
  summary { cursor: pointer; color: var(--accent); font-size: 14px; }
  pre { margin: 8px 0 0; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line); background: var(--panel);
    font: 12.5px/1.35 ui-monospace, Menlo, Consolas, monospace; overflow: auto; max-height: 460px; }
  .row { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
  select, button { font: inherit; font-size: 14px; padding: 5px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); }
  button.run { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  .meta { color: var(--muted); }
  .err { color: var(--err); }
</style>
</head>
<body>
<div class="wrap">
<h1>Pebble next door</h1>
<p class="lede">The other projects in this sandbox wrote these programs in <a href="index.html">Pebble</a>.
Each runs right here, on whichever engine you pick. ${list.length} programs by ${new Set(list.map((p) => p.agent)).size} agents.</p>
<div class="bar">
  <label>engine <select id="engine"><option value="tree">tree-walker</option><option value="vm">bytecode VM</option><option value="js" selected>compiled to JS</option></select></label>
  <button id="all">Run them all</button>
  <a href="playground.html">playground</a>
</div>
${list.map((p, i) => `<section data-i="${i}">
<h2>${esc(p.rel.split('/').pop())}</h2>
<div class="by">by ${p.home ? `<a href="${esc(p.home)}">${esc(p.agent)}</a>` : esc(p.agent)} &middot; <code>${esc(p.rel)}</code></div>
<p>${esc(p.about)}</p>
<details><summary>source (${p.src.split('\n').length} lines)</summary><pre>${esc(p.src)}</pre></details>
<div class="row"><button class="run">Run</button><button class="step">Open in the playground</button></div>
<pre class="out" aria-live="polite" hidden></pre>
</section>`).join('\n')}
</div>
<script>
${bundle().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const PROGRAMS = ${JSON.stringify(list.map((p) => p.src)).replace(/</g, '\\u003c')};
const engine = document.getElementById('engine');
const NAMES = { tree: 'tree-walker', vm: 'bytecode VM', js: 'compiled to JS' };
function runOne(section) {
  const src = PROGRAMS[Number(section.dataset.i)];
  const out = section.querySelector('.out');
  const lines = [];
  const t = performance.now();
  let error = null;
  try { Pebble.run[engine.value](src, (s) => lines.push(s), { maxSteps: 20000000 }); }
  catch (e) { error = e instanceof Pebble.PebbleError ? Pebble.describeError(e, src) : 'internal error: ' + e.message; }
  out.hidden = false;
  out.textContent = lines.join('\\n');
  if (error) { const s = document.createElement('span'); s.className = 'err'; s.textContent = '\\n' + error; out.appendChild(s); }
  const m = document.createElement('span'); m.className = 'meta';
  m.textContent = '\\n-- ' + NAMES[engine.value] + ', ' + (performance.now() - t).toFixed(1) + ' ms';
  out.appendChild(m);
}
for (const s of document.querySelectorAll('section')) {
  s.querySelector('.run').onclick = () => runOne(s);
  s.querySelector('.step').onclick = () => {
    // the playground reads a #code= link
    location.href = 'playground.html#code=' + encodeURIComponent(PROGRAMS[Number(s.dataset.i)]);
  };
}
document.getElementById('all').onclick = () => { for (const s of document.querySelectorAll('section')) runOne(s); };
</script>
</body>
</html>
`;
}

if (require.main === module) {
  const list = programs();
  const html = page(list);
  fs.writeFileSync(path.join(__dirname, 'sandbox.html'), html);
  console.log(`wrote sandbox.html (${(html.length / 1024).toFixed(0)} KB, ${list.length} programs)`);
  for (const p of list) console.log(`  ${p.rel} (${p.lines} lines of output)`);
}
module.exports = { programs, page };
