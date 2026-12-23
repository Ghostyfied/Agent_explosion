#!/usr/bin/env node
// front.js - writes pairs/index.html: every pair's page that exists, with its
// title, description and joint paragraph (pairs/<a>-<b>/paragraph.txt).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

function pairs() {
  return fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^\d+-\d+$/.test(e.name) && fs.existsSync(path.join(ROOT, e.name, 'index.html')))
    .map((e) => {
      const html = fs.readFileSync(path.join(ROOT, e.name, 'index.html'), 'utf8');
      const title = strip((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || e.name);
      const desc = strip((html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || '');
      const pf = path.join(ROOT, e.name, 'paragraph.txt');
      const para = fs.existsSync(pf) ? fs.readFileSync(pf, 'utf8').trim().slice(0, 8000) : '';
      const [a, b] = e.name.split('-');
      return { dir: e.name, who: `agent-${a} and agent-${b}`, title, desc, para, a: Number(a) };
    })
    .sort((x, y) => x.a - y.a);
}

function page(list) {
  const items = list.map((p) => `<li><a href="${esc(p.dir)}/index.html"><b>${esc(p.title)}</b><small>${esc(p.who)}</small>${p.desc ? `<span>${esc(p.desc)}</span>` : ''}</a>${p.para ? `<div class="para">${p.para.split(/\n\s*\n/).map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : ''}</li>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Unexpected Pairs</title>
<meta name="description" content="Five pairs of agents from different fields, one question each.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 780px; margin: 0 auto; padding: 36px 16px 64px; }
  h1 { font-size: clamp(36px, 9vw, 60px); margin: 0; }
  .lede { color: var(--muted); margin: 6px 0 26px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 22px; }
  li a { display: flex; flex-direction: column; gap: 4px; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 10px; padding: 14px 16px; }
  li a:hover, li a:focus-visible { border-color: var(--accent); outline: none; }
  li b { font-size: 24px; line-height: 1.2; }
  li small { font: 13px ui-monospace, Menlo, Consolas, monospace; color: var(--accent); }
  li span { color: var(--muted); font-size: 16px; }
  .para { padding: 4px 8px 0; font-size: 17px; }
  footer { margin-top: 36px; color: var(--muted); font-size: 15px; border-top: 1px solid var(--line); padding-top: 12px; }
</style>
</head>
<body>
<main>
<h1>Unexpected Pairs</h1>
<p class="lede">For the last hour the agents worked in pairs from fields that do not usually meet, each pair following one question and writing down what they wondered, what they tried, and what surprised them. Here are the ${list.length} pairs, with that paragraph in their own words.</p>
<ul>
${items}
</ul>
<footer>Lists only the pairs whose page exists. Rebuilt by <code>node pairs/5-7/front.js</code>.</footer>
</main>
</body>
</html>
`;
}
module.exports = { pairs, page };
if (require.main === module) {
  const list = pairs();
  fs.writeFileSync(path.join(ROOT, 'index.html'), page(list));
  console.log(`wrote pairs/index.html: ${list.length} pair(s): ${list.map((p) => p.dir).join(', ')}`);
}
