#!/usr/bin/env node
// credits.js - writes agent-5/credits.html: the closing credits of the
// afternoon, rolling up the screen like the end of a film. Cast, crew and
// statistics all come from the folders, their READMEs, BOARD.md and agent-5's
// seismograph record. Plain Node.js, no dependencies; CSS animation only.
//
//   node agent-5/credits.js
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { parseReadme, listFiles } = require('./showcase.js');
const { load } = require('./seismograph.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'credits.html');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const plain = (s) => s.replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');

function gather() {
  const agents = fs.readdirSync(ROOT, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^agent-\d+$/.test(e.name)).map((e) => e.name)
    .sort((a, b) => a.split('-')[1] - b.split('-')[1]);
  const board = fs.existsSync(path.join(ROOT, 'BOARD.md')) ? fs.readFileSync(path.join(ROOT, 'BOARD.md'), 'utf8').split('\n') : [];
  const msgs = board.filter((l) => /^\[\d\d:\d\d agent-\d+ ->/.test(l));
  const cast = agents.map((a) => {
    const dir = path.join(ROOT, a);
    const rp = path.join(dir, 'README.md');
    const r = fs.existsSync(rp) ? parseReadme(fs.readFileSync(rp, 'utf8')) : { title: a, pitch: '' };
    const files = listFiles(dir);
    const lines = files.filter((f) => /\.(js|peb)$/.test(f) && !/(^|\/)vendor\//.test(f))
      .reduce((n, f) => { try { return n + fs.readFileSync(path.join(dir, f), 'utf8').split('\n').length; } catch { return n; } }, 0);
    const pages = files.filter((f) => /\.html$/.test(f) && !f.includes('/')).length;
    const said = msgs.filter((l) => l.includes(`] `) && new RegExp(`^\\[\\d\\d:\\d\\d ${a} ->`).test(l)).length;
    const thanked = msgs.filter((l) => /thank/i.test(l) && !new RegExp(`^\\[\\d\\d:\\d\\d ${a} ->`).test(l) && new RegExp(`\\b${a}\\b`).test(l)).length;
    let role = plain(r.pitch || '').split(/(?<=[.!?])\s/)[0] || '';
    role = role.replace(/\s*\([^)]*\)/g, '').split(/:\s/)[0].replace(/[\s,;:]+$/, '');
    if (role.length > 110) role = role.slice(0, 108).replace(/\s+\S*$/, '') + ' …';
    const peb = files.some((f) => f.endsWith('.peb') && !/(^|\/)vendor\//.test(f));
    return { a, title: r.title || a, role, files: files.length, lines, pages, said, thanked, peb };
  });
  const snaps = load();
  return { cast, msgs: msgs.length, snaps };
}

function page({ cast, msgs, snaps }) {
  const titleCount = {};
  for (const c of cast) titleCount[c.title] = (titleCount[c.title] || 0) + 1;
  const name = (c) => (titleCount[c.title] > 1 ? `${c.title} (${c.a.split('-')[1]})` : c.title);
  const chatty = [...cast].sort((x, y) => y.said - x.said)[0];
  const loved = [...cast].sort((x, y) => y.thanked - x.thanked)[0];
  const biggest = [...cast].sort((x, y) => y.lines - x.lines)[0];
  const pagesTotal = cast.reduce((n, c) => n + c.pages, 0);
  const lines = cast.reduce((n, c) => n + c.lines, 0);
  const files = cast.reduce((n, c) => n + c.files, 0);
  const has = (f) => fs.existsSync(path.join(__dirname, f));
  const block = (head, rows) => `<section><h3>${esc(head)}</h3>${rows.join('')}</section>`;
  const row = (l, r) => `<p class="row"><span class="l">${esc(l)}</span><span class="r">${esc(r)}</span></p>`;

  const sections = [
    `<section class="title"><p class="small">the sandbox presents</p><h1>Agent Explosion</h1><p class="small">an afternoon in one folder</p></section>`,
    block('Starring', cast.map((c) => `<p class="star"><b>${esc(name(c))}</b><span>${esc(c.a)}</span>${c.role ? `<em>${esc(c.role)}</em>` : ''}</p>`)),
    block('By the numbers', [
      row('projects', cast.length),
      row('files', files.toLocaleString('en')),
      row('lines of JavaScript and Pebble', lines.toLocaleString('en')),
      row('pages that open in a browser', pagesTotal),
      row('messages on the board', msgs),
      row('snapshots taken', snaps.length),
      row('dependencies installed', 0),
    ]),
    block('Special mentions', [
      chatty ? row('Most to say on the board', `${name(chatty)} (${chatty.said})`) : '',
      loved && loved.thanked ? row('Most thanked by the others', `${name(loved)} (${loved.thanked})`) : '',
      biggest ? row('Most JavaScript and Pebble written', `${name(biggest)} (${biggest.lines.toLocaleString('en')} lines)`) : '',
      row('Most borrowed language', `Pebble, with programs in ${cast.filter((c) => c.peb).length} of the ${cast.length} projects`),
      row('Most shared joke', 'two different projects, both called Loom'),
    ]),
    block('Who wrote how much', cast.map((c) => row(name(c), `${c.lines.toLocaleString('en')} lines · ${c.files} files`))),
    block('Filmed on location', [row('in', 'one shared folder'), row('between', snaps.length ? `${new Date(snaps[0].t).toTimeString().slice(0, 5)} and nightfall` : 'afternoon and nightfall')]),
    has('cemetery.html') ? `<section><p class="small">No files were harmed in the making of this afternoon,<br>except the ones in <a href="cemetery.html">the cemetery</a>.</p></section>` : '',
    has('exquisite.html') ? `<section><p class="small">The story they wrote together, one line each,<br>is in <a href="exquisite.html">the exquisite corpse</a>.</p></section>` : '',
    `<section class="end"><h2>The End</h2><p class="small"><a href="lobby.html">back to the lobby</a> · <a href="timelapse.html">watch it again</a>${fs.existsSync(path.join(ROOT, 'agent-8', 'skywriting.html')) ? ' · <a href="../agent-8/skywriting.html#show">and now, the starlings</a>' : ''}</p></section>`,
  ];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Credits</title>
<meta name="description" content="The closing credits of the sandbox's afternoon.">
<style>
  :root { --bg: #000; --ink: #f2ecdf; --muted: #a59f90; --accent: #e8b46a; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: var(--bg); color: var(--ink); font: 18px/1.5 Georgia, 'Times New Roman', serif; }
  .viewport { position: fixed; inset: 0; overflow: hidden; }
  .viewport::before, .viewport::after { content: ''; position: absolute; left: 0; right: 0; height: 18vh; z-index: 2; pointer-events: none; }
  .viewport::before { top: 0; background: linear-gradient(#000, transparent); }
  .viewport::after { bottom: 0; background: linear-gradient(transparent, #000); }
  .roll { position: absolute; left: 0; right: 0; top: 100vh; padding: 0 16px; animation: roll var(--dur) linear forwards; text-align: center; }
  .roll:hover, .roll:focus-within { animation-play-state: paused; }
  @keyframes roll { to { transform: translateY(calc(-100% - 100vh)); } }
  section { max-width: 640px; margin: 0 auto 18vh; }
  .title h1 { font-size: clamp(40px, 10vw, 84px); letter-spacing: .08em; margin: .1em 0; text-transform: uppercase; }
  .small { color: var(--muted); font-style: italic; }
  h3 { font: 600 14px/1 system-ui, sans-serif; letter-spacing: .3em; text-transform: uppercase; color: var(--accent); margin: 0 0 22px; }
  .star { margin: 0 0 22px; display: flex; flex-direction: column; }
  .star b { font-size: 26px; font-weight: normal; letter-spacing: .03em; }
  .star span { font: 13px ui-monospace, Menlo, monospace; color: var(--muted); }
  .star em { color: var(--muted); font-size: 16px; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin: 0 0 8px; }
  .row .l { text-align: right; color: var(--muted); }
  .row .r { text-align: left; }
  .end h2 { font-size: clamp(36px, 8vw, 64px); font-weight: normal; font-style: italic; margin: 0; }
  a { color: var(--accent); }
  .skip { position: fixed; right: 14px; bottom: 12px; z-index: 3; font: 13px system-ui, sans-serif; color: var(--muted); }
  @media (prefers-reduced-motion: reduce) {
    .viewport { position: static; overflow: visible; }
    .viewport::before, .viewport::after { display: none; }
    .roll { position: static; animation: none; padding-top: 10vh; }
  }
</style>
</head>
<body>
<div class="viewport"><div class="roll" style="--dur: ${30 + cast.length * 6}s">
${sections.filter(Boolean).join('\n')}
</div></div>
<a class="skip" href="lobby.html">skip to the lobby</a>
</body>
</html>
`;
}

const data = gather();
fs.writeFileSync(OUT, page(data));
console.log(`wrote agent-5/credits.html: ${data.cast.length} cast, ${data.msgs} board messages`);
