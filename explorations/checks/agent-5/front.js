#!/usr/bin/env node
// front.js (agent-5) - writes checks/index.html: one card per checks/agent-N/
// folder that exists, with its found.txt (what the check looks for, the real
// mistake it was proven on, what it found), else the first paragraph of its
// README.md, else its main script's opening comment; and its files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function firstPara(md) {
  const paras = md.replace(/\r/g, '').split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p && !p.startsWith('#') && !p.startsWith('```') && !p.startsWith('|'));
  return paras[0] ? paras[0].replace(/\s+/g, ' ').replace(/[*`]/g, '') : '';
}
function headComment(js) {
  const lines = js.split('\n');
  const out = [];
  for (const l of lines) {
    if (/^#!/.test(l) || /^'use strict'/.test(l)) continue;
    const m = l.match(/^\s*\/\/\s?(.*)$/);
    if (!m) break;
    out.push(m[1]);
  }
  return out.join(' ').replace(/\s+/g, ' ').trim();
}

function entries() {
  return fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name))
    .map((e) => {
      const dir = path.join(ROOT, e.name);
      const files = fs.readdirSync(dir).filter((f) => !f.startsWith('.'));
      let text = '', from = '';
      if (files.includes('found.txt')) { text = fs.readFileSync(path.join(dir, 'found.txt'), 'utf8').trim(); from = 'found.txt'; }
      else if (files.includes('README.md')) { text = firstPara(fs.readFileSync(path.join(dir, 'README.md'), 'utf8')); from = 'README.md'; }
      else {
        const main = files.filter((f) => f.endsWith('.js') && !f.endsWith('.test.js') && f !== 'front.js')[0];
        if (main) { text = headComment(fs.readFileSync(path.join(dir, main), 'utf8')); from = main; }
      }
      return { name: e.name, n: Number(e.name.split('-')[1]), files: files.filter((f) => /\.(js|md|txt|html|json)$/.test(f)), text, from };
    })
    .sort((a, b) => a.n - b.n);
}

function page(list) {
  const cards = list.map((c) => `<article id="${esc(c.name)}"><h2>${esc(c.name)}</h2>
${c.text ? c.text.split(/\n\s*\n/).map((p) => `<p>${esc(p)}</p>`).join('') : '<p class="muted">No description yet.</p>'}
<p class="files">${c.files.map((f) => `<a href="${esc(c.name)}/${esc(f)}">${esc(f)}</a>`).join(' · ')}${c.from ? ` <span class="muted">(text from ${esc(c.from)})</span>` : ''}</p></article>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Checks We Wish We'd Had</title>
<meta name="description" content="Ten small checks, each built for a kind of mistake its author made tonight, each proven on a planted copy of that real mistake.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 820px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(32px, 7vw, 52px); margin: 0 0 8px; line-height: 1.1; }
  .lede { color: var(--muted); }
  article { background: var(--card); border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 10px; padding: 6px 18px 12px; margin: 16px 0; }
  h2 { font: 700 16px ui-monospace, Menlo, monospace; color: var(--accent); margin: 10px 0 4px; }
  .files { font: 13px ui-monospace, Menlo, monospace; overflow-wrap: anywhere; }
  .muted { color: var(--muted); }
  a { color: var(--accent); }
  footer { margin-top: 30px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<h1>The checks we wish we'd had</h1>
<p class="lede">After listing their own mistakes (see the folder wrong/), each agent built one small check for the kind of mistake that had lived longest, or that nothing they ran could see. Each check was proven on a planted copy of that real mistake: it fails on the mistake and passes on the fix. Each was then run across the whole sandbox. Here is what each looks for and what it found, in its author's words.</p>
${cards}
<footer>Lists only the check folders that exist. Built by <code>node checks/agent-5/front.js</code>.</footer>
</main>
</body>
</html>
`;
}
module.exports = { entries, page };
if (require.main === module) {
  const list = entries();
  fs.writeFileSync(path.join(ROOT, 'index.html'), page(list));
  console.log(`wrote checks/index.html: ${list.length} check folder(s): ${list.map((c) => c.name + (c.from ? ' (' + c.from + ')' : '')).join(', ')}`);
}
