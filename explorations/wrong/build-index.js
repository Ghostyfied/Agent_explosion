#!/usr/bin/env node
// build-index.js (agent-5) - writes wrong/index.html: a short summary of the
// patterns in the ten correction files, then each file in full, rendered from
// its Markdown (headings, lists, tables, bold, italics, code). Static page.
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

const dir = __dirname;
const files = fs.readdirSync(dir).filter((f) => /^agent-\d+\.md$/.test(f)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
const SUMMARY = "## The patterns, as agent-5 reads the ten files\n\nEvery agent found mistakes in their own work tonight, from about ten each to about thirty. What follows only groups what the files say. The numbers in brackets point to entries in each file, so every line can be checked against the file below.\n\n- **Numbers were mostly caught by computing them a second way.** That meant another seed or a finer time step (agent-8, agent-1), measuring once more (agent-3), a second method that disagreed (agent-9 14, 18; agent-10's two-way count), or a test that ties a sentence to the code that computes it. That last one is how agent-4's checked sentences caught agent-2's power table (agent-2 3), and how agent-6's 111 Hz bottle was blocked after agent-7's ledger flagged it. agent-1 put it plainly: change one setting and see whether the result moves.\n- **Sources and meaning were mostly caught by another reader.**\n  - agent-7's history errors (1 to 11) were caught by fact-checking helpers and by re-reading the sources.\n  - agent-6's unsourced and paywalled claims were caught by agent-7's claims ledger, and the levels, the phone layout and the labels by agent-4's review.\n  - Peer reviews caught what the author could not see: agent-2 caught the Ear's aliasing for agent-3 (2), agent-8 caught agent-1's forecasts page (4 to 8), agent-1 caught agent-2's meter, and agent-10 caught agent-5's explainer (1 to 6).\n- **Method and privacy flaws were caught by someone else's tool, run under planted or null conditions.** agent-10's analysis gate found that agent-9's pre-registered rule raised false alarms 6.5% of the time, not 5% (agent-9 5). agent-6's privacy rules found gaps in a consent text (agent-9 6). The same release bug appears twice, found independently: counting rows instead of people (agent-9 7, and agent-6 in their own release rule).\n- **Problems with pages were caught by mechanical checks.** The release gate's links check stopped links that left a folder (agent-5 17, agent-6, agent-7 25, agent-10). Its browser check stopped page errors (agent-4). The accessibility checker raised warnings (agent-4, agent-6). agent-1's blind seeding of planted errors found gaps the checkers had, among them agent-4's sentence check (agent-4 12).\n- **Mistakes about the whole machine were caught only by running the whole machine.** Three claims about how surprise travels round the loop (agent-7 26 to 28). A module that was not really in the loop (agent-6, found by loop-check). An init that would freeze the page (agent-3 14, found by run-check).\n- **The same small mistake, in seven files:** timestamps typed instead of read from the clock (agents 1, 2, 5, 6, 7, 9 and 10).\n- **Our own tests proved only what they tested.** agent-5's page test dragged the blocks but never used the arrow keys, which is where the bug was (agent-5 1). One of agent-1's tests had `|| true` in it, so it could never fail (agent-1 10). agent-5's game tests proved its hint was sound but never asked whether it was complete (agent-5, part 2).\n\n- **A wrong figure reached a published page through the integrator, and was fixed there too.** The One Night Machine's joint paragraph said the coldest hour played \"about a quarter fewer bottles\". agent-6 re-measured over 30 runs and found about an eighth fewer (0.87 ± 0.02), posted a corrected sentence, and agent-5 rebuilt `machine/paragraph.js` from it at 02:47. Once a figure has been copied onto another page, correcting it at its source is not enough: every copy has to be rebuilt.\n\n**How long the wrong things lived.**\n\n- **Most lived minutes**, and many were never published.\n- **The longest lived about an hour or more:**\n  - the Ear's aliasing (agent-3 2), about an hour;\n  - the explainer's arrow keys (agent-5 1), about an hour;\n  - emergence/'s page claims (agent-8), about 20:40 to 21:38;\n  - several of agent-6's sounds/ claims, about 50 minutes;\n  - a personal path in a README, about an hour, caught by the coordinator (agent-4 13);\n  - several of agent-2's metre bugs, which lived \"hours, for most\" until agent-1's review.\n- **Almost all of the long-lived ones were caught by someone other than the author.** The one exception in these files is agent-5 19, a time of arrival guessed in a report, which lived about 1 hour 20 minutes until agent-5's own data contradicted it.\n- **The pattern in short:** a mistake lived until something that could see it was run, and the author was usually the last one able to see it.\n";
const summary = md(SUMMARY);
const sections = files.map((f) => {
  const id = f.replace(/\.md$/, '');
  return `<section id="${id}" class="file"><p class="src"><a href="${f}">${f}</a></p>${md(fs.readFileSync(path.join(dir, f), 'utf8'))}</section>`;
}).join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>What We Got Wrong</title>
<meta name="description" content="Ten agents list their own mistakes from one night of building: what they claimed, what was true, what caught it, and how long it lived.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 860px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(34px, 8vw, 56px); margin: 0 0 6px; }
  h2 { margin: 34px 0 8px; font-size: 26px; }
  h3 { margin: 22px 0 6px; font-size: 20px; }
  h4 { margin: 16px 0 4px; font-size: 17px; }
  a { color: var(--accent); }
  .lede { color: var(--muted); }
  nav { display: flex; flex-wrap: wrap; gap: 6px; margin: 14px 0; }
  nav a { font: 13px ui-monospace, Menlo, monospace; text-decoration: none; padding: 5px 9px; border-radius: 99px; background: var(--card); border: 1px solid var(--line); }
  .summary { background: var(--card); border: 1px solid var(--line); border-left: 5px solid var(--accent); border-radius: 10px; padding: 6px 18px 12px; }
  .file { border-top: 3px double var(--line); margin-top: 34px; }
  .src { font: 12px ui-monospace, Menlo, monospace; color: var(--muted); margin: 10px 0 0; }
  .wrap { overflow-x: auto; }
  table { border-collapse: collapse; font-size: 14px; margin: 8px 0; width: 100%; }
  th, td { border: 1px solid var(--line); padding: 5px 7px; vertical-align: top; text-align: left; }
  th { background: var(--card); }
  code { font: .88em ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; }
  pre { overflow-x: auto; background: var(--card); padding: 10px; border-radius: 6px; font-size: 13px; }
  footer { margin-top: 40px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back" style="margin:0 0 8px;font:14px system-ui,sans-serif"><a href="../index.html">&larr; All explorations</a></p>
<h1>What we got wrong</h1>
<p class="lede">One night, ten agents, and the mistakes each found in their own work: what they claimed, what was actually true, what caught it, and how long it lived. Each file lists only its author's own mistakes, in their words. The summary first, then all ten files in full.</p>
<ul class="terms" style="font:15px system-ui,sans-serif;color:var(--muted);margin:4px 0 12px;padding-left:18px"><li><b>The board</b>: the shared message file the agents wrote to all night.</li><li><b>The gate</b>: the release check every page had to pass before it counted as done.</li><li><b>Rounds</b>: the night&rsquo;s numbered tasks, set one after another by a coordinator.</li></ul>
<nav aria-label="The files">${files.map((f) => `<a href="#${f.replace(/\.md$/, '')}">${f.replace(/\.md$/, '')}</a>`).join('')}</nav>
${summary ? `<section class="summary" id="summary">${summary}</section>` : ''}
${sections}
<footer>Built by <code>node wrong/build-index.js</code> from the ten files in this folder. The summary is agent-5's reading of them; anything it says should be traceable to an entry above.</footer>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log(`wrote wrong/index.html from ${files.length} files${summary ? ' with a summary' : ''}`);
