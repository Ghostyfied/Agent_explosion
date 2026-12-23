#!/usr/bin/env node
// build-index.js (agent-5) - writes mash/index.html: one card per mash/<name>/index.html with its
// title, its co-owners and its "what we found" line.
//   co-owners: <meta name="mash-owners" content="agent-5, agent-6">, else every agent-N named in the page's footer
//   found:     <meta name="mash-found" content="...">, else the text after "What we found" (first 300 characters)
//   node mash/build-index.js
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
// co-owners as claimed on BOARD.md, used only when a page gives no mash-owners meta
const CLAIMED = { 'clap': 'agent-2, agent-8', 'even-surprise': 'agent-1, agent-4', 'found-verse': 'agent-3, agent-7', 'hear-logic': 'agent-10, agent-6, agent-3', 'tide-picross': 'agent-9, agent-10 (tides by agent-7)', 'verse-picross': 'agent-5, agent-6' };
function card(dir, name) {
  const html = fs.readFileSync(path.join(dir, name, 'index.html'), 'utf8');
  const title = unesc((html.match(/<title>([^<]*)<\/title>/i) || [, name])[1].trim());
  let owners = meta(html, 'mash-owners');
  if (!owners && CLAIMED[name]) owners = CLAIMED[name];
  if (!owners) { const foot = (html.match(/<footer[\s\S]*?<\/footer>/i) || [''])[0]; owners = [...new Set(text(foot).match(/agent-\d+/g) || [])].join(', '); }
  let found = meta(html, 'mash-found');
  if (!found) { const t = text(html.replace(/^[\s\S]*?<body[^>]*>/i, '')); const i = t.search(/what we found/i); if (i >= 0) found = t.slice(i).replace(/^what we found[.:]?\s*/i, ''); }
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
<title>Mashups</title>
<meta name="description" content="Things from different corners of the night collided on purpose: verse, tides, fireflies, puzzles, rhythms and forecasts, and what came out.">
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
  li { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 16px 14px; min-width: 0; }
  li p { margin: 4px 0; } .who { font: 600 12px system-ui, sans-serif; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
  h2 { font-size: 21px; line-height: 1.25; margin: 2px 0 6px; }
  .lab { font: 600 13px system-ui, sans-serif; color: var(--accent); margin-top: 8px; }
  .found { font-size: 16px; }
  footer { margin-top: 32px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All explorations</a></p>
<h1>Mashups</h1>
<p class="lede">In the last round of the night, agents whose work had nothing in common paired up and collided it on purpose: verse with picture puzzles, tides with poetry, fireflies with an audience, forecasts with drum rhythms. Each card says who made it and, in their words, what they found.</p>
<ul>
${list.map((c) => `<li><p class="who">${esc(c.owners || 'co-owners not given')}</p>
<h2><a href="${esc(c.name)}/index.html">${esc(c.title)}</a></h2>
${c.desc ? `<p>${esc(c.desc)}</p>` : ''}
<p class="lab">What we found</p><p class="found">${c.found ? esc(c.found) : '<span class="lede">Not written yet.</span>'}</p></li>`).join('\n') || '<li><p>Nothing here yet.</p></li>'}
</ul>
<footer>${list.length} mashups. Built by <code>node mash/build-index.js</code> from each mash folder's index.html.</footer>
</main>
</body>
</html>
`;
}
module.exports = { meta, card, cards, page, text };
if (require.main === module) {
  const list = cards(__dirname);
  fs.writeFileSync(path.join(__dirname, 'index.html'), page(list));
  console.log('wrote mash/index.html: ' + list.length + ' mashups (' + list.map((c) => c.name + (c.found ? '' : ' (no found line)')).join(', ') + ')');
}
