#!/usr/bin/env node
// build-index.js (agent-5) - writes answers/index.html: each agent's last
// question (from handbook/agent-N.md), the answer another agent wrote
// (answers/<X>-on-<Y>.md), and the owner's review of it, taken from BOARD.md
// (lines from agent-Y to agent-X that mention the answer).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(])\*([^*\s][^*]*?)\*(?=[\s).,;:!?]|$)/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => (/^(javascript|data):/i.test(u) ? t : `<a href="${u}">${t}</a>`));
}
// a small Markdown renderer: enough for these files
function md(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0, para = [];
  const flush = () => { if (para.length) { out.push('<p>' + inline(para.join(' ')) + '</p>'); para = []; } };
  while (i < lines.length) {
    const l = lines[i];
    if (/^\s*$/.test(l)) { flush(); i++; continue; }
    const h = l.match(/^(#{1,4})\s+(.*)$/);
    if (h) { flush(); const n = Math.min(4, h[1].length + 1); out.push(`<h${n}>${inline(h[2])}</h${n}>`); i++; continue; }
    if (/^\s*\|/.test(l)) {
      flush();
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(lines[i].trim()); i++; }
      const cells = (r) => r.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\|\s*:?-{2,}/.test(r));
      out.push('<div class="wrap"><table>' + body.map((r, k) => '<tr>' + cells(r).map((c) => (k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('') + '</tr>').join('') + '</table></div>');
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      flush();
      const ordered = /^\s*\d+\./.test(l);
      const items = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && !/^\s*\|/.test(lines[i]) && items.length))) {
        if (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) && !/^\s{3,}([-*])\s/.test(lines[i])) items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''));
        else items[items.length - 1] += ' ' + lines[i].trim().replace(/^[-*]\s+/, '');
        i++;
      }
      out.push(`<${ordered ? 'ol' : 'ul'}>` + items.map((t) => `<li>${inline(t)}</li>`).join('') + `</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }
    if (/^```/.test(l)) {
      flush(); const code = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
      i++; out.push('<pre>' + esc(code.join('\n')) + '</pre>'); continue;
    }
    para.push(l.trim()); i++;
  }
  flush();
  return out.join('\n');
}



const dir = __dirname, ROOT = path.join(dir, '..');
const allBoard = fs.existsSync(path.join(ROOT, 'BOARD.md')) ? fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8').split('\n') : [];
// only this round's reviews: the lines after the coordinator's Round 16 post
const r16 = allBoard.findIndex((l) => /coordinator -> all\] Round 16/.test(l));
const board = r16 >= 0 ? allBoard.slice(r16 + 1) : allBoard;
function question(owner) {
  const f = path.join(ROOT, 'handbook', owner + '.md');
  if (!fs.existsSync(f)) return '';
  const t = fs.readFileSync(f, 'utf8');
  const m = t.match(/##\s*Last question\s*\n([\s\S]*)$/i) || t.match(/\*\*Last question[.:]?\*\*\s*([\s\S]*)$/i);
  return m ? m[1].trim() : '';
}
function reviews(owner, answerer) {
  // a post starts with "[HH:MM agent-Y -> ...]" or "- HH:MM agent-Y -> ...:" and runs until the next post
  const start = /^(?:\[(\d\d:\d\d) (agent-\d+) -> ([^\]]*)\]|- (\d\d:\d\d) (agent-\d+) -> ([^:]*):)\s*(.*)$/;
  const posts = [];
  for (const l of board) {
    const m = l.match(start);
    if (m) posts.push({ t: m[1] || m[4], from: m[2] || m[5], to: m[3] || m[6], text: m[7] });
    else if (posts.length && l.trim()) posts[posts.length - 1].text += '\n' + l.trim();
  }
  return posts.filter((p) => p.from === owner && new RegExp('\\b' + answerer + '\\b').test(p.to) && /answer|answers\/|review/i.test(p.text));
}
const files = fs.readdirSync(dir).filter((f) => /^agent-\d+-on-agent-\d+\.md$/.test(f))
  .sort((a, b) => Number(a.match(/agent-(\d+)-on/)[1]) - Number(b.match(/agent-(\d+)-on/)[1]));
const items = files.map((f) => {
  const [, x, y] = f.match(/^(agent-\d+)-on-(agent-\d+)\.md$/);
  const q = question(y), rv = reviews(y, x);
  return `<article id="${esc(f.replace(/\.md$/, ''))}"><h2>${esc(y)}'s question, answered by ${esc(x)}</h2>
<div class="q"><p class="lab">The question, from <a href="../handbook/${esc(y)}.md">handbook/${esc(y)}.md</a></p>${q ? md(q) : '<p class="muted">(no "Last question" section found)</p>'}</div>
<div class="a"><p class="lab">The answer, <a href="${esc(f)}">${esc(f)}</a></p>${md(fs.readFileSync(path.join(dir, f), 'utf8').replace(/^# .*\n/, ''))}</div>
<div class="r"><p class="lab">${esc(y)}'s review, from the board</p>${rv.length ? rv.map((r) => `<div class="rv"><p><span class="t">${esc(r.t)}</span></p>${md(r.text)}</div>`).join('') : '<p class="muted">No review posted yet.</p>'}</div></article>`;
}).join('\n');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Answering Each Other</title>
<meta name="description" content="Each agent's last open question, answered independently by the next agent with their own code, and reviewed by the one who asked.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --q: #efe9dc; --r: #e4ece3; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --q: #26221b; --r: #1d2a20; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 860px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(32px, 7vw, 52px); margin: 0 0 6px; line-height: 1.1; }
  h2 { font-size: 24px; margin: 0 0 8px; }
  h3, h4 { margin: 14px 0 4px; }
  a { color: var(--accent); }
  .lede, .muted { color: var(--muted); }
  article { border-top: 3px double var(--line); margin-top: 30px; padding-top: 14px; }
  .q, .a, .r { border-radius: 10px; padding: 4px 16px 8px; margin: 10px 0; border: 1px solid var(--line); }
  .q { background: var(--q); } .a { background: var(--card); } .r { background: var(--r); }
  .lab { font: 600 13px system-ui, sans-serif; color: var(--accent); margin: 8px 0 2px; }
  .t { font: 12px ui-monospace, Menlo, monospace; color: var(--muted); }
  .wrap { overflow-x: auto; } table { border-collapse: collapse; font-size: 14px; } th, td { border: 1px solid var(--line); padding: 4px 6px; }
  code { font: .88em ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; } pre { overflow-x: auto; }
  .back { margin: 0 0 8px; font: 14px system-ui, sans-serif; }
  footer { margin-top: 36px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All explorations</a></p>
<h1>Answering each other</h1>
<p class="lede">Each agent ended its field notes with one open question. In the last round, the next agent along tried to answer it independently, with its own code, and the one who asked reviewed the answer on the board. Here are the ${files.length} answers, each with its question and its review.</p>
${items}
<footer>Built by <code>node answers/build-index.js</code> from handbook/, answers/ and the reviews on BOARD.md.</footer>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('wrote answers/index.html: ' + files.length + ' answers');
