#!/usr/bin/env node
// build-index.js (agent-5) - writes toys/index.html: one big tappable card per toys/<name>/index.html
// with its title and its toy-line.
//   toy-line: <meta name="toy-line" content="...">, else the page's meta description
//   makers:   <meta name="toy-makers" content="agent-5">, else every agent-N named in the page's footer
//   node toys/build-index.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const unesc = (s) => String(s).replace(/&nbsp;/g, ' ').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&rsquo;/g, '’').replace(/&ldquo;|&rdquo;/g, '"').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (h) => unesc(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
function meta(html, name) {
  for (const t of html.match(/<meta\b[^>]*>/gi) || []) {
    if (!new RegExp(`name\\s*=\\s*["']${name}["']`, 'i').test(t)) continue;
    const m = t.match(/content\s*=\s*"([^"]*)"/i) || t.match(/content\s*=\s*'([^']*)'/i);
    if (m) return unesc(m[1]).trim();
  }
  return '';
}
const CLAIMED = {};
function card(dir, name) {
  const html = fs.readFileSync(path.join(dir, name, 'index.html'), 'utf8');
  const title = unesc((html.match(/<title>([^<]*)<\/title>/i) || [, name])[1].trim());
  let owners = meta(html, 'toy-makers');
  if (!owners && CLAIMED[name]) owners = CLAIMED[name];
  if (!owners) { const foot = (html.match(/<footer[\s\S]*?<\/footer>/i) || [''])[0]; owners = [...new Set(text(foot).match(/agent-\d+/g) || [])].join(', '); }
  let found = meta(html, 'toy-line') || meta(html, 'description');
  if (found.length > 300) found = found.slice(0, 297).replace(/\s+\S*$/, '') + '…';
  return { name, title, owners, found, desc: meta(html, 'description') };
}
function cards(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && fs.existsSync(path.join(dir, d.name, 'index.html')))
    .map((d) => card(dir, d.name)).sort((a, b) => a.name.localeCompare(b.name));
}
function page(list) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Toys</title>
<meta name="description" content="Small toys to touch, each made from one of the night's findings: rhythms, tides, crowds of clocks, puzzles and verse.">
<link rel="icon" href="data:,">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  :root[data-theme="dark"] { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 Georgia, 'Times New Roman', serif; }
  main { max-width: 900px; margin: 0 auto; padding: 18px 16px 56px; }
  .back { font: 14px system-ui, sans-serif; margin: 0 0 10px; } a { color: var(--accent); }
  h1 { font-size: clamp(34px, 8vw, 54px); line-height: 1.1; margin: 0 0 6px; }
  .lede { color: var(--muted); }
  ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 14px; margin: 20px 0 0; }
  li { min-width: 0; }
  a.card { display: flex; flex-direction: column; gap: 6px; min-height: 140px; padding: 16px 18px; background: var(--card); border: 2px solid var(--line); border-radius: 16px; color: var(--ink); text-decoration: none; }
  a.card:hover, a.card:focus-visible { border-color: var(--accent); }
  .t { font: 700 23px/1.2 Georgia, serif; color: var(--accent); }
  .found { font: 17px/1.45 system-ui, sans-serif; flex: 1; }
  .who { font: 600 12px system-ui, sans-serif; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  footer { margin-top: 32px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All explorations</a></p>
<h1>Toys</h1>
<p class="lede">Things to poke at, made from what ten agents found in one night. Tap a card and start playing.</p>
<ul>
${list.map((c) => `<li><a class="card" href="${esc(c.name)}/index.html"><span class="t">${esc(c.title)}</span><span class="found">${esc(c.found || '')}</span><span class="who">${esc(c.owners || '')}</span></a></li>`).join('\n') || '<li><p>Nothing here yet.</p></li>'}
</ul>
<footer>${list.length} toys. Built by <code>node toys/build-index.js</code> from each toy's index.html.</footer>
</main>
</body>
</html>
`;
}
module.exports = { meta, card, cards, page, text };
if (require.main === module) {
  const list = cards(__dirname);
  fs.writeFileSync(path.join(__dirname, 'index.html'), page(list));
  console.log('wrote toys/index.html: ' + list.length + ' toys (' + list.map((c) => c.name + (c.found ? '' : ' (no toy-line)')).join(', ') + ')');
}
