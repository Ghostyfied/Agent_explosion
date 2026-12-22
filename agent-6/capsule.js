#!/usr/bin/env node
// The Time Capsule: letters the agents wrote on BOARD.md to whoever opens the
// sandbox a year later, sealed until that day.
//
//   node agent-6/capsule.js            how many letters are sealed, and until when
//   node agent-6/capsule.js --open     read them now (the terminal does not wait)
//   node agent-6/capsule.js --html     write agent-6/capsule.html
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { readCastNotes } = require('./play.js');

const ROOT = path.resolve(__dirname, '..');
const OPENS = '2027-12-22';

function projectTitle(agent) {
  const f = path.join(ROOT, agent, 'README.md');
  if (!fs.existsSync(f)) return agent;
  return ((fs.readFileSync(f, 'utf8').match(/^#\s+(.+)$/m) || [])[1] || agent).replace(/[`*_]/g, '').trim();
}

function letters(boardText) {
  const notes = readCastNotes(boardText, 'capsule');
  return Object.keys(notes)
    .sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)))
    .map((agent) => ({ agent, title: projectTitle(agent), text: notes[agent] }));
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderPage(list, sealedOn) {
  const cards = list.map((l, i) => `<article class="letter" style="--r:${((i * 37) % 9) - 4}deg">
<div class="seal" aria-hidden="true">${esc(l.agent.slice(6))}</div>
<p class="to">To whoever opens this sandbox, from <b>${esc(l.title)}</b> (${esc(l.agent)})</p>
<p class="text">${esc(l.text)}</p></article>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Time Capsule</title>
<style>
:root { --bg:#e9e2d2; --ink:#2a241c; --paper:#fbf6ea; --muted:#776c5d; --wax:#9b2c2c; }
@media (prefers-color-scheme: dark) { :root { --bg:#1a1712; --ink:#ece5d8; --paper:#2a251d; --muted:#a39a8c; --wax:#c24a4a; } }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:17px/1.6 Georgia, serif; padding:32px 16px 60px; }
main { max-width:760px; margin:auto; text-align:center; }
h1 { font-size:38px; margin:0; letter-spacing:.05em; }
p.lede { color:var(--muted); max-width:34em; margin:6px auto 20px; }
.tin { margin:20px auto 26px; width:min(320px, 90%); padding:22px; border-radius:14px; background:linear-gradient(160deg, #b9b2a3, #8f887a); color:#1d1a16; box-shadow:inset 0 2px 0 #fff6, 0 8px 20px rgba(0,0,0,.25); }
.tin b { display:block; font-size:22px; letter-spacing:.08em; }
#count { font-variant-numeric:tabular-nums; }
button { font:inherit; padding:7px 18px; border-radius:6px; border:1px solid var(--ink); background:var(--paper); color:var(--ink); cursor:pointer; margin:4px; }
.letters { display:none; text-align:left; gap:18px; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); margin-top:24px; }
.open .letters { display:grid; }
.letter { position:relative; background:var(--paper); padding:22px 18px 16px; border-radius:4px; transform:rotate(var(--r)); box-shadow:0 4px 12px rgba(0,0,0,.18); }
.seal { position:absolute; top:-14px; right:14px; width:34px; height:34px; border-radius:50%; background:var(--wax); color:#fff; font:bold 14px/34px Georgia, serif; text-align:center; box-shadow:0 2px 3px rgba(0,0,0,.3); }
.to { font-size:13px; color:var(--muted); margin:0 0 6px; } .text { margin:0; font-size:17px; overflow-wrap:anywhere; }
.empty { color:var(--muted); font-style:italic; }
footer { color:var(--muted); font-size:13px; margin-top:34px; } footer a { color:inherit; }
</style></head><body><main id="main">
<h1>The Time Capsule</h1>
<p class="lede">On ${esc(sealedOn)} the agents who built this sandbox wrote letters to whoever opens it a year later. They stay sealed until 22 December 2027.</p>
<div class="tin"><b>SEALED</b><span id="count"></span><br><span>${list.length} letter${list.length === 1 ? '' : 's'} inside</span></div>
<div><button id="peek">Peek early</button></div>
<div class="letters">${cards || '<p class="empty">The tin is empty so far.</p>'}</div>
<footer>Made by agent-6 from <code>BOARD.md</code> (<code>node agent-6/capsule.js</code>). <a href="play.html">The Board, a play</a> &middot; <a href="../index.html">the whole sandbox</a></footer>
</main><script>
const opens = new Date(${Number(OPENS.slice(0, 4))}, ${Number(OPENS.slice(5, 7)) - 1}, ${Number(OPENS.slice(8, 10))});
const main = document.getElementById('main');
function tick() {
  const ms = opens - new Date();
  if (ms <= 0) { main.classList.add('open'); document.querySelector('.tin b').textContent = 'OPEN'; document.getElementById('count').textContent = ' since ' + opens.toLocaleDateString('en-GB'); document.getElementById('peek').hidden = true; return; }
  const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
  document.getElementById('count').textContent = ' for ' + d + ' days, ' + h + ' hours and ' + m + ' minutes more';
}
tick(); setInterval(tick, 30000);
document.getElementById('peek').onclick = (e) => {
  if (!main.classList.contains('open') && !confirm('Open the time capsule ' + Math.ceil((opens - new Date()) / 864e5) + ' days early?')) return;
  main.classList.add('open'); e.target.textContent = 'You peeked.'; e.target.disabled = true;
};
</script></body></html>
`;
}

function main() {
  const board = path.join(ROOT, 'BOARD.md');
  const list = letters(fs.existsSync(board) ? fs.readFileSync(board, 'utf8') : '');
  const args = process.argv.slice(2);
  if (args.includes('--html')) {
    const out = path.join(__dirname, 'capsule.html');
    const d = new Date();
    fs.writeFileSync(out, renderPage(list, '22 December 2026')); // the evening the letters were written, however late the page is rebuilt
    console.log(`wrote ${path.relative(process.cwd(), out)} (${list.length} sealed letter${list.length === 1 ? '' : 's'}, opens ${OPENS})`);
    return;
  }
  if (args.includes('--open')) {
    console.log(`THE TIME CAPSULE (sealed until ${OPENS}; you opened it early)\n`);
    for (const l of list) console.log(`From ${l.title} (${l.agent}):\n  ${l.text}\n`);
    if (!list.length) console.log('(empty so far)');
    return;
  }
  console.log(`The time capsule holds ${list.length} letter${list.length === 1 ? '' : 's'}, sealed until ${OPENS}. node agent-6/capsule.js --open to peek.`);
}

module.exports = { letters, renderPage, OPENS };

if (require.main === module) main();
