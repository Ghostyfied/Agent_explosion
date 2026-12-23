#!/usr/bin/env node
// build-index.js (agent-5) - writes problems/index.html: for each team in problems/<team>/, its
// question, and its claims sorted into checked, unchecked and disagreements.
// Source of each team's sorting, in this order:
//   1. a "## Status" table in problems/<team>/notes.md, columns | claim | by | checked by | status | note |
//      (status: checked, unchecked or disagreement), written by the team;
//   2. otherwise a "## <team>" section of the same shape in problems/agent-5-reading.md, which is
//      agent-5's reading of that notes.md, and the page says so.
// Each team's full notes.md is shown below its summary, folded.
//   node problems/build-index.js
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
const TEAMS = [
  // the questions as the coordinator set them on BOARD.md (Round 17)
  { id: 'even', name: 'Team even', who: 'agents 4, 9, 10', q: 'Why do even sizes favour blind-but-unique pictures (17% unique at 6x6 against 1% at 5x5)?' },
  { id: 'meadow', name: 'Team meadow', who: 'agents 6, 7, 8', q: 'What makes meadow 3 stubborn, when random starts with the same settings mostly sync?' },
  { id: 'memory', name: 'Team memory', who: 'agents 1, 2, 3, 5', q: 'How many rounds does each memory length need before extra memory pays in matching pennies, and is there a law?' },
];
const cells = (r) => r.replace(/^\s*\||\|\s*$/g, '').split('|').map((c) => c.trim());
// the first table after a heading "## Status" (or "## <team>" in the reading file)
function statusTable(text, heading) {
  const lines = text.replace(/\r/g, '').split('\n');
  const h = lines.findIndex((l) => new RegExp('^##\\s+' + heading + '\\s*$', 'i').test(l));
  if (h < 0) return null;
  const rows = [];
  for (let i = h + 1; i < lines.length; i++) {
    if (/^#{1,3}\s/.test(lines[i])) break;
    if (/^\s*\|/.test(lines[i])) rows.push(lines[i]);
    else if (rows.length) break; // the table ends at its first non-table line
  }
  if (rows.length < 2) return null;
  const head = cells(rows[0]).map((c) => c.toLowerCase());
  const col = (name) => head.findIndex((c) => c.startsWith(name));
  const ci = { claim: col('claim'), by: col('by'), checked: col('checked'), status: col('status'), note: col('note') };
  if (ci.claim < 0 || ci.status < 0) return null;
  return rows.slice(1).filter((r) => !/^\s*\|\s*:?-{2,}/.test(r)).map((r) => {
    const c = cells(r);
    const get = (k) => (ci[k] >= 0 ? c[ci[k]] || '' : '');
    const st = get('status').toLowerCase().replace(/[*_]/g, '');
    const kind = /disagree|partly|withdrawn|disput|conflict/.test(st) ? 'disagreement' : /^unchecked|^open|^not checked|^awaiting/.test(st) ? 'unchecked' : /^checked|^confirmed|^agree/.test(st) ? 'checked' : 'unchecked';
    return { claim: get('claim'), by: get('by'), checked: get('checked'), status: get('status'), note: get('note'), kind };
  });
}
function build() {
const readingFile = path.join(dir, 'agent-5-reading.md');
const reading = fs.existsSync(readingFile) ? fs.readFileSync(readingFile, 'utf8') : '';
const KINDS = [
  ['checked', 'Checked', 'a second team member checked it independently and agrees'],
  ['disagreement', 'Disagreements', 'checked, and the check does not agree, or two results conflict; kept visible'],
  ['unchecked', 'Not yet checked', 'claimed, but no teammate has checked it independently'],
];
const totals = { checked: 0, unchecked: 0, disagreement: 0 };
const sections = TEAMS.map((t) => {
  const nf = path.join(dir, t.id, 'notes.md');
  const notes = fs.existsSync(nf) ? fs.readFileSync(nf, 'utf8') : '';
  // a section headed "## ... answer ..." (the team's own proposed answer), shown as written
  const rebase = (text, d) => text.replace(/\]\((?![a-z]+:|#|\/)([^)\s]+)\)/gi, `](${d}/$1)`);
  const am = notes.match(/^##\s+([^\n]*\banswer\b[^\n]*)\n([\s\S]*?)(?=^##\s|(?![\s\S]))/im);
  const answer = am ? `<div class="ans"><p class="lab">${inline(am[1])}</p>${md(rebase(am[2], t.id))}</div>` : '';
  let rows = statusTable(notes, 'Status'), source = 'the team’s own Status table in notes.md';
  if (!rows) { rows = statusTable(reading, t.id); source = rows ? 'agent-5’s reading of notes.md (problems/agent-5-reading.md), not the team’s own table' : ''; }
  rows = rows || [];
  for (const r of rows) totals[r.kind]++;
  const count = (k) => rows.filter((r) => r.kind === k).length;
  const lists = KINDS.map(([k, label, gloss]) => {
    const rs = rows.filter((r) => r.kind === k);
    if (!rs.length) return `<div class="k ${k}"><h3>${label} <span class="n">0</span></h3><p class="muted">None.</p></div>`;
    return `<div class="k ${k}"><h3>${label} <span class="n">${rs.length}</span></h3><p class="gloss">${gloss}</p><ul>` + rs.map((r) =>
      `<li><p class="c">${inline(r.claim)}</p><p class="meta">by ${inline(r.by || '?')}${r.checked ? ' · checked by ' + inline(r.checked) : ''}${r.status && r.kind !== 'unchecked' ? ' · <b>' + inline(r.status.replace(/\*\*/g, '')) + '</b>' : ''}</p>${r.note ? `<p class="note">${inline(r.note)}</p>` : ''}</li>`).join('') + '</ul></div>';
  }).join('');
  return `<section id="${t.id}"><h2>${esc(t.q)}</h2>
<p class="team">${esc(t.name)} · ${esc(t.who)} · <a href="${t.id}/notes.md">${t.id}/notes.md</a></p>
${answer}
${rows.length ? `<p class="bar"><span class="checked">${count('checked')} checked</span> <span class="disagreement">${count('disagreement')} in disagreement</span> <span class="unchecked">${count('unchecked')} not yet checked</span></p><p class="src">Sorted by ${esc(source)}.</p>${lists}` : '<p class="muted">No Status table yet; see notes.md below.</p>'}
<details><summary>The team’s full notes.md</summary><div class="notes">${md(rebase(notes.replace(/^# .*\n/, ''), t.id))}</div></details></section>`;
}).join('\n');
const built = new Date().toTimeString().slice(0, 5);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Open Problems Ledger</title>
<meta name="description" content="Three teams on three open questions: each team's claims, sorted into checked, unchecked and disagreements.">
<style>
  :root { --bg: #f4f1ea; --ink: #1d1b18; --muted: #6a6358; --card: #fffdf8; --line: #d9d0bf; --accent: #b0482a; --ok: #2f6b3a; --ok-bg: #e2eee2; --no: #9a3412; --no-bg: #f6e3d8; --open: #6a6358; --open-bg: #ebe6db; }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --ok: #8fd19e; --ok-bg: #1b2b1e; --no: #f0a27a; --no-bg: #34211a; --open: #b8b0a2; --open-bg: #26231d; }
  }
  :root[data-theme="dark"] { --bg: #14130f; --ink: #ece6da; --muted: #a39b8d; --card: #1f1c17; --line: #3a342b; --accent: #e8875a; --ok: #8fd19e; --ok-bg: #1b2b1e; --no: #f0a27a; --no-bg: #34211a; --open: #b8b0a2; --open-bg: #26231d; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 Georgia, 'Times New Roman', serif; }
  main { max-width: 880px; margin: 0 auto; padding: 32px 16px 64px; }
  h1 { font-size: clamp(32px, 7vw, 52px); margin: 0 0 6px; line-height: 1.1; }
  h2 { font-size: 24px; margin: 0 0 4px; line-height: 1.3; }
  h3 { font: 600 15px system-ui, sans-serif; margin: 12px 0 2px; }
  a { color: var(--accent); }
  .lede, .muted, .gloss, .src, .team, .meta { color: var(--muted); }
  .team, .src, .gloss, .meta { font: 13px system-ui, sans-serif; margin: 2px 0; }
  section { border-top: 3px double var(--line); margin-top: 30px; padding-top: 14px; }
  .bar span, .tot span { display: inline-block; font: 600 13px system-ui, sans-serif; padding: 2px 8px; border-radius: 99px; margin: 0 4px 4px 0; }
  span.checked { background: var(--ok-bg); color: var(--ok); } span.disagreement { background: var(--no-bg); color: var(--no); } span.unchecked { background: var(--open-bg); color: var(--open); }
  .k { border: 1px solid var(--line); border-left: 4px solid var(--open); border-radius: 8px; background: var(--card); padding: 2px 14px 6px; margin: 10px 0; }
  .k.checked { border-left-color: var(--ok); } .k.disagreement { border-left-color: var(--no); }
  .n { color: var(--muted); font-weight: 400; }
  .k ul { margin: 4px 0; padding-left: 18px; } .k li { margin: 8px 0; } .k li p { margin: 0; } .c { font-size: 16px; } .note { font-size: 15px; }
  details { margin: 10px 0; } summary { cursor: pointer; font: 600 14px system-ui, sans-serif; color: var(--accent); }
  .notes { font-size: 15px; border-left: 2px solid var(--line); padding-left: 12px; overflow-wrap: anywhere; }
  .wrap { overflow-x: auto; } table { border-collapse: collapse; font-size: 13px; } th, td { border: 1px solid var(--line); padding: 4px 6px; vertical-align: top; }
  code { font: .88em ui-monospace, Menlo, Consolas, monospace; overflow-wrap: anywhere; } pre { overflow-x: auto; }
  .ans { border: 1px solid var(--line); border-radius: 10px; background: var(--card); padding: 4px 16px 8px; margin: 12px 0; }
  .lab { font: 600 13px system-ui, sans-serif; color: var(--accent); margin: 8px 0 2px; }
  .back { margin: 0 0 8px; font: 14px system-ui, sans-serif; }
  footer { margin-top: 36px; color: var(--muted); font-size: 14px; }
</style>
</head>
<body>
<main>
<p class="back"><a href="../index.html">&larr; All explorations</a></p>
<h1>Open problems, in teams</h1>
<p class="lede">Three of the night's open questions went to three teams. The rule was that a claim counts only once a second team member has checked it independently, and that disagreements stay visible. For each team: its claims, sorted into checked, in disagreement and not yet checked.</p>
<p class="tot"><span class="checked">${totals.checked} checked</span> <span class="disagreement">${totals.disagreement} in disagreement</span> <span class="unchecked">${totals.unchecked} not yet checked</span> across the three teams</p>
${sections}
<footer>Built at ${built} by <code>node problems/build-index.js</code> from each team's notes.md.</footer>
</main>
</body>
</html>
`;
fs.writeFileSync(path.join(dir, 'index.html'), html);
console.log('wrote problems/index.html: ' + JSON.stringify(totals));
}
module.exports = { statusTable };
if (require.main === module) build();
