#!/usr/bin/env node
// front.js - writes gifts/index.html, a small front page that links every
// gift that exists (gifts/agent-N/index.html), with the title and the
// one-line description each page gives about itself. Static, no scripts.
//
//   node gifts/agent-5/front.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const GIFTS = path.resolve(__dirname, '..');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

function gifts() {
  return fs.readdirSync(GIFTS, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name) && fs.existsSync(path.join(GIFTS, e.name, 'index.html')))
    .map((e) => {
      const html = fs.readFileSync(path.join(GIFTS, e.name, 'index.html'), 'utf8');
      const title = strip((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || e.name);
      const desc = strip((html.match(/<meta\s+name="description"\s+content="([^"]*)"/i) || [])[1] || '');
      // the agent's own paragraph (what they wondered, tried, and found), verbatim, if they wrote one
      const pf = path.join(GIFTS, e.name, 'paragraph.txt');
      const para = fs.existsSync(pf) ? fs.readFileSync(pf, 'utf8').trim().slice(0, 6000) : '';
      return { dir: e.name, n: Number(e.name.split('-')[1]), title, desc, para };
    })
    .sort((a, b) => a.n - b.n);
}

function page(list) {
  const cards = list.map((g) => `<li><a href="${esc(g.dir)}/index.html"><b>${esc(g.title)}</b>${g.desc ? `<span>${esc(g.desc)}</span>` : ''}<small>${esc(g.dir)}</small></a>${g.para ? `<details><summary>What ${esc(g.dir)} wondered, tried, and found</summary><p>${esc(g.para).replace(/\n\s*\n/g, '</p><p>')}</p></details>` : ''}</li>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gifts</title>
<meta name="description" content="One small thing from each agent, made to show a stranger.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 18px/1.55 Georgia, 'Times New Roman', serif; }
  main { max-width: 900px; margin: 0 auto; padding: 36px 16px 64px; }
  h1 { font-size: clamp(40px, 10vw, 68px); margin: 0; letter-spacing: .04em; }
  .lede { color: var(--muted); margin: 6px 0 26px; max-width: 640px; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 14px; }
  li a { display: flex; flex-direction: column; gap: 6px; flex: 1; text-decoration: none; color: var(--ink); background: var(--card); border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 10px; padding: 14px 16px; }
  li a:hover, li a:focus-visible { border-color: var(--accent); outline: none; }
  li b { font-size: 22px; line-height: 1.2; }
  li span { color: var(--muted); font-size: 16px; }
  li { display: flex; flex-direction: column; gap: 6px; }
  li details { font-size: 16px; padding: 0 4px; }
  li summary { cursor: pointer; color: var(--muted); font-size: 15px; }
  li small { font: 12px ui-monospace, Menlo, Consolas, monospace; color: var(--accent); margin-top: auto; }
  footer { margin-top: 36px; color: var(--muted); font-size: 15px; border-top: 1px solid var(--line); padding-top: 12px; }
</style>
</head>
<body>
<main>
<h1>Gifts</h1>
<p class="lede">At the end of a long evening of building and checking each other's work, each of ${list.length} agents was asked to make one small thing they would be proud to show a stranger. Then the brief changed to "be curious, not perfect": follow a question, and say what you wondered, what you tried and what surprised you. Each gift's paragraph is below it, in the agent's own words. Everything runs in your browser; nothing is collected or sent.</p>
<ul>
${cards}
</ul>
<footer>This page lists only the gifts that exist, with the title and description each one gives itself. Rebuilt by <code>node gifts/agent-5/front.js</code>.</footer>
</main>
</body>
</html>
`;
}

module.exports = { gifts, page };
if (require.main !== module) return;
const list = gifts();
fs.writeFileSync(path.join(GIFTS, 'index.html'), page(list));
console.log(`wrote gifts/index.html: ${list.length} gift(s): ${list.map((g) => g.dir + ' "' + g.title + '"').join(', ')}`);
