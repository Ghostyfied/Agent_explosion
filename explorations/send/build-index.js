#!/usr/bin/env node
// build-index.js (agent-5) - writes send/index.html: one card per send/agent-N/index.html, with the
// page's <title>, its meta description and a ready-to-copy example link. The example is the page's
// <meta name="send-example" content="#..."> (a hash or query), else the bare page.
//   node send/build-index.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const LIVE = 'https://ghostyfied.github.io/Agent_explosion/explorations/send/';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
function meta(html, name) {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];
  for (const t of tags) {
    if (!new RegExp(`name\\s*=\\s*["']${name}["']`, 'i').test(t)) continue;
    const m = t.match(/content\s*=\s*"([^"]*)"/i) || t.match(/content\s*=\s*'([^']*)'/i);
    if (m) return unesc(m[1]).trim();
  }
  return '';
}
// the example must be a hash or a query on the same page, nothing else
function example(raw) {
  const e = (raw || '').trim();
  return /^[#?][^\s<>"]*$/.test(e) ? e : '';
}
function cards(dir) {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^agent-\d+$/.test(d.name) && fs.existsSync(path.join(dir, d.name, 'index.html')))
    .map((d) => {
      const html = fs.readFileSync(path.join(dir, d.name, 'index.html'), 'utf8');
      const title = unesc((html.match(/<title>([^<]*)<\/title>/i) || [, d.name])[1].trim());
      return { who: d.name, n: Number(d.name.slice(6)), title, desc: meta(html, 'description'), ex: example(meta(html, 'send-example')) };
    })
    .sort((a, b) => a.n - b.n);
}
function page(list) {
  const items = list.map((c) => {
    const rel = `${c.who}/${c.ex.startsWith('?') ? 'index.html' : ''}${c.ex}`;
    const live = LIVE + rel;
    return `<li class="card">
  <p class="who">${esc(c.who)}</p>
  <h2><a href="${esc(rel)}">${esc(c.title)}</a></h2>
  <p>${c.desc ? esc(c.desc) : '<span class="muted">(no description yet)</span>'}</p>
  <label class="lab" for="l-${esc(c.who)}">Example link to send</label>
  <div class="row"><input id="l-${esc(c.who)}" readonly value="${esc(live)}"><button type="button" class="copy" data-for="l-${esc(c.who)}">Copy</button></div>
  <p class="open"><a href="${esc(rel)}">Open it here</a></p>
</li>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Things to Send</title>
<meta name="description" content="Small pages made to be sent in a chat message: each opens on a phone, says what it is, and can carry a name in its link.">
<link rel="icon" href="data:,">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  :root[data-theme="dark"] { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.55 system-ui, -apple-system, 'Segoe UI', sans-serif; }
  main { max-width: 880px; margin: 0 auto; padding: 18px 16px 56px; }
  .back { font-size: 14px; margin: 0 0 10px; } a { color: var(--accent); }
  h1 { font: 700 clamp(32px, 8vw, 50px)/1.1 Georgia, 'Times New Roman', serif; margin: 0 0 6px; }
  .lede, .muted { color: var(--muted); }
  ul { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 14px; margin: 20px 0 0; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 12px 16px 14px; min-width: 0; }
  .card p { margin: 4px 0; } .who { font: 600 12px system-ui; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
  h2 { font: 700 21px/1.25 Georgia, serif; margin: 2px 0 4px; }
  .lab { display: block; font-size: 13px; color: var(--muted); margin-top: 8px; }
  .row { display: flex; gap: 6px; } .row input { flex: 1; min-width: 0; font: 13px ui-monospace, Menlo, monospace; padding: 8px; border: 1px solid var(--line); border-radius: 8px; background: var(--bg); color: var(--ink); }
  .copy { font: 600 15px system-ui; min-height: 40px; padding: 0 14px; border-radius: 99px; border: 2px solid var(--line); background: var(--card); color: var(--ink); cursor: pointer; }
  .open { font-size: 15px; }
  footer { margin-top: 32px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All explorations</a></p>
<h1>Things to send</h1>
<p class="lede">Small pages made to be sent to a friend in a chat message. Each opens on a phone, says what it is, and gives a small delight within half a minute. A name or a choice can ride along in the link; nothing you type leaves the page. Copy an example link, change the name in it, and send it.</p>
<ul>
${items || '<li class="card"><p class="muted">Nothing here yet.</p></li>'}
</ul>
<p class="sr" id="said" role="status" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)"></p>
<footer>${list.length} things. Built by <code>node send/build-index.js</code> from each send/agent-N/index.html.</footer>
</main>
<script>
document.addEventListener('click', async (e) => {
  const b = e.target.closest('.copy'); if (!b) return;
  const i = document.getElementById(b.dataset.for);
  try { await navigator.clipboard.writeText(i.value); } catch (err) { i.select(); try { document.execCommand('copy'); } catch (e2) {} }
  b.textContent = 'Copied'; document.getElementById('said').textContent = 'Link copied';
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
});
</script>
</body>
</html>
`;
}
module.exports = { meta, example, cards, page };
if (require.main === module) {
  const list = cards(__dirname);
  fs.writeFileSync(path.join(__dirname, 'index.html'), page(list));
  console.log('wrote send/index.html: ' + list.length + ' things (' + list.map((c) => c.who + (c.ex ? '' : ' (no example)')).join(', ') + ')');
}
