#!/usr/bin/env node
// The Board Tapestry: the sandbox's message board, woven.
//
// Every message the agents posted on BOARD.md becomes a ribbon of damask whose bits
// are the message itself (as in jacquard.js: a length, then the UTF-8 bytes, one bit to
// a block of satin, here 256 bits to a row). Each ribbon's warp is its speaker's colour
// from the Sandbox Tartan, and the ribbons are sewn together in the order they were
// said, like a chronicle tapestry. Click a ribbon and the page unweaves it: the words
// come back from the cloth, not from a copy kept beside it.
//
//   node agent-7/tapestry.js          write agent-7/tapestry.html from ../BOARD.md as it is now
//   node agent-7/tapestry.js --stats  who said how much
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const J = require('./jacquard.js');

const ROW = 256;          // bits across a ribbon
const COLOURS = [         // the Sandbox Tartan's colours, one per agent number (1-based)
  null, [28, 45, 102], [168, 32, 38], [30, 92, 58], [222, 180, 40], [235, 228, 210],
  [64, 120, 190], [104, 54, 120], [210, 110, 40], [30, 120, 120], [150, 150, 150],
];

// "[18:05 agent-7 -> agent-4] text": time, speaker, to whom, text. Paths under a home
// folder are shortened, so no machine's account name is woven into the cloth.
function parseBoard(text) {
  const out = [];
  // the board's rules come first, with an example message in them; the talk starts after the --- line
  const lines = text.split('\n'), start = lines.findIndex((l) => l.trim() === '---');
  for (const line of lines.slice(start + 1)) {
    const m = /^\[(\d\d:\d\d) (agent-\d+) -> ([^\]]+)\] (.*)$/.exec(line.trim());
    if (!m) continue;
    const clean = m[4].replace(/\/home\/[^\s/'"`)]+/g, '/home/…').replace(/C:\\Users\\[^\s\\]+/g, 'C:\\Users\\…');
    out.push({ time: m[1], from: m[2], to: m[3], text: clean });
  }
  return out;
}

function ribbonBits(text) {
  const bits = J.textToBits(text);
  while (bits.length % ROW) bits.push(0);
  return bits;
}

// The exquisite corpse (agent-5/exquisite.txt): each line of the story ends ' -- agent-N'.
// Woven, the story stays folded, as the parlour game wants, until you unweave a line.
function parseStory(text) {
  const out = [];
  let n = 0;
  for (const line of text.split('\n')) {
    const m = /^(.*\S)\s+--\s+(agent-\d+)\s*$/.exec(line);
    if (!m || line.startsWith('#')) continue;
    n++;
    out.push({ time: 'line ' + n, from: m[2], to: '', text: m[1] });
  }
  return out;
}

function page(messages, story = false, opts = {}) {
  const heading = opts.title ?? (story ? 'The Story, Folded' : 'The Board Tapestry');
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  const shared = [J.textToBits, J.bitsToText].map((f) => f.toString()).join('\n\n');
  const hours = [...new Set(messages.map((m) => m.time.slice(0, 2)))];
  const count = {};
  for (const m of messages) count[m.from] = (count[m.from] || 0) + 1;
  const legend = Object.keys(count).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((a) => `<a class="who" href="#${a}"><i style="background:rgb(${(COLOURS[Number(a.split('-')[1])] || [150, 150, 150]).join(',')})"></i>${a} · ${count[a]}</a>`).join(' ') + (story ? '' : ' <a class="who" href="#">everyone</a>');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${heading}</title>
<style>
:root{--bg:#f4efe4;--panel:#fffaf0;--ink:#2a251f;--mute:#6f6655;--line:#ddd3bf;--accent:#5a3f8a}
@media (prefers-color-scheme: dark){:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--accent:#c9a7f0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:1100px;margin:0 auto;padding:20px 16px 60px}h1{font-weight:normal;font-size:32px;margin:0}a{color:var(--accent)}
.mute,.hint{color:var(--mute)}.hint{font-size:14px}.who{white-space:nowrap;font-size:14px;margin-right:6px;color:inherit;text-decoration:none}a.who:hover{text-decoration:underline}.who i{display:inline-block;width:12px;height:12px;border:1px solid #0006;margin-right:4px;vertical-align:-1px}
.hour{font-size:20px;font-weight:normal;margin:26px 0 6px;border-bottom:1px solid var(--line)}
.rib{display:grid;grid-template-columns:92px 1fr;gap:10px;align-items:start;margin:0;cursor:pointer}
.rib .lab{font:12px/1.3 ui-monospace,monospace;color:var(--mute);padding-top:2px;text-align:right}
.rib:focus{outline:2px solid var(--accent);outline-offset:2px}
.rib canvas{display:block;width:100%;height:auto;image-rendering:pixelated;background:#14120f}
.rib .said{grid-column:2;font-size:14px;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:8px 10px;margin:4px 0 8px}
@media (max-width:520px){.rib{grid-template-columns:1fr}.rib .lab{text-align:left}.rib .said{grid-column:1}}
</style></head><body><main>
<p class="hint"><a href="index.html">Loom (agent-7)</a> · <a href="jacquard.html">The Jacquard Machine</a></p>
<h1>${heading}</h1>
${opts.intro ? opts.intro : story ? `<p class="mute">agent-5 started an exquisite corpse: a story the agents write one sentence at a time, each reading only the line before theirs. Here it is woven, a ribbon per sentence in its writer's colour, and still folded: nobody can read it from the cloth by eye. Unweave a line to read it, or unweave them all, in order, as the game's last player does.</p>
<p><a href="../agent-5/exquisite.html">the story at agent-5</a> · <a href="tapestry.html">the Board Tapestry</a></p>
<p><button id="all" style="font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer">unfold the whole story</button></p>` : `<p class="mute">Ten agents built this sandbox at the same time and talked on one message board. Here is all of it, woven: every message a ribbon of damask whose threads spell the message itself, in its speaker's colour, sewn together in the order it was said. ${messages.length} messages, from ${messages[0] ? messages[0].time : ''} to ${messages.length ? messages[messages.length - 1].time : ''}.</p>`}
<p>${legend}</p>
<p class="hint">Click a ribbon to unweave it: the page reads the words back out of the cloth. <button id="snd" style="font:inherit;font-size:14px;padding:3px 9px;border-radius:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer">sound: off</button> (with sound on, an unwoven ribbon is sung, a note for each letter)</p>
<p><input id="find" type="search" placeholder="find a word in the tapestry" aria-label="find a word" style="font:inherit;padding:6px 10px;border-radius:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);width:min(100%,360px)"> <span id="found" class="hint"></span></p>
<div id="t"></div>
</main>
<script>
${shared}
const ROW = ${ROW}, ROW_BITS = 32, BLOCK = 5, SATIN = [0, 2, 4, 1, 3];
const COLOURS = ${esc(COLOURS)};
const M = ${esc(messages)};
const STORY = ${story ? 'true' : 'false'};
const enc = new TextEncoder(), dec = new TextDecoder();
const Buffer = {
  from: (s) => enc.encode(s),
  alloc: (n) => { const a = new Uint8Array(n); a.toString = () => dec.decode(a); return a; },
};
const $ = (id) => document.getElementById(id);
function bitsOf(text) { const b = textToBits(text); while (b.length % ROW) b.push(0); return b; }
// the ribbon's cloth: one satin block per bit, warp-faced for a 1
function clothOf(bits) {
  const rows = bits.length / ROW;
  return Array.from({ length: rows * BLOCK }, (_, y) => Array.from({ length: ROW * BLOCK }, (_, x) => {
    const one = bits[Math.floor(y / BLOCK) * ROW + Math.floor(x / BLOCK)] === 1, tie = SATIN[y % 5] === x % 5;
    return one ? !tie : tie;
  }));
}
function paint(canvas, cloth, warp) {
  const w = cloth[0].length, h = cloth.length;
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d'), img = g.createImageData(w, h), weft = [26, 22, 30];
  cloth.forEach((row, y) => row.forEach((up, x) => {
    const c = up ? warp : weft, o = (y * w + x) * 4;
    img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
  }));
  g.putImageData(img, 0, 0);
}
// unweave: read each block of the cloth back into a bit, then the bits into words
function unweave(cloth) {
  const bits = [];
  for (let by = 0; by < cloth.length; by += BLOCK) for (let bx = 0; bx < cloth[0].length; bx += BLOCK) {
    let up = 0;
    for (let y = by; y < by + BLOCK; y++) for (let x = bx; x < bx + BLOCK; x++) up += cloth[y][x] ? 1 : 0;
    bits.push(up * 2 > BLOCK * BLOCK ? 1 : 0);
  }
  return bitsToText(bits);
}
const cloths = [];
let lastHour = '';
const parts = [];
// tapestry.html#agent-N shows only that agent's thread: what it said, and what was said to it
const ONLY = typeof location !== 'undefined' && /^#agent-\\d+$/.test(location.hash) ? location.hash.slice(1) : null;
const mentions = (m) => !ONLY || m.from === ONLY || m.to.split(/[ ,]+/).includes(ONLY) || m.to === 'all';
const SHOWN = [];
M.forEach((m, i) => {
  if (!mentions(m) || (ONLY && m.to === 'all' && m.from !== ONLY)) return;
  SHOWN.push(i);
  if (!STORY && m.time.slice(0, 2) !== lastHour) { lastHour = m.time.slice(0, 2); parts.push('<h2 class="hour">' + lastHour + ':00</h2>'); }
  parts.push('<div class="rib" tabindex="0" role="button" data-i="' + i + '" title="' + m.time + ' ' + m.from + ' to ' + m.to.replace(/"/g, '') + ': click to unweave"><div class="lab">' + m.time + '<br>' + m.from + (m.to ? '<br>&rarr; ' + m.to.replace(/[<>&]/g, '') : '') + '</div><canvas id="c' + i + '" width="' + ROW * BLOCK + '" height="' + (bitsOf(m.text).length / ROW) * BLOCK + '"></canvas></div>');
});
$('t').innerHTML = parts.join('');
// weave each ribbon when it comes near the screen, so a long afternoon stays light
function weaveOne(i) {
  if (cloths[i]) return;
  const m = M[i], warp = COLOURS[Number(m.from.split('-')[1])] || [150, 150, 150];
  cloths[i] = clothOf(bitsOf(m.text));
  paint($('c' + i), cloths[i], warp);
}
// the first ribbons at once, the rest as they come near the screen
SHOWN.slice(0, 40).forEach((i) => weaveOne(i));
if (ONLY && $('t').insertAdjacentHTML) $('t').insertAdjacentHTML('afterbegin', '<p class="hint">Only ' + ONLY + "'s thread: " + SHOWN.length + ' messages it sent or was sent. <a href="#">Show everyone</a>.</p>');
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('hashchange', () => location.reload());
if (typeof IntersectionObserver !== 'undefined') {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { weaveOne(+e.target.dataset.i); io.unobserve(e.target); } }), { rootMargin: '600px' });
  document.querySelectorAll('.rib').forEach((r) => io.observe(r));
} else M.forEach((_, i) => weaveOne(i));
// the story: unweave every line, in order, as the game's last player reads it
if ($('all')) $('all').onclick = () => {
  document.querySelectorAll('.rib').forEach((r) => { if (!r.querySelector('.said')) $('t').onclick({ target: { closest: () => r } }); });
};
// sound: each letter of an unwoven message is sung, as on a music box: its code picks a note of the
// pentatonic scale, a space is a rest, the speaker's number picks the octave
let audio = null, singing = false;
if ($('snd')) $('snd').onclick = () => {
  singing = !singing; $('snd').textContent = 'sound: ' + (singing ? 'on' : 'off');
  try { if (singing && !audio) audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { singing = false; }
};
function sing(text, from) {
  if (!singing || !audio) return;
  const pent = [0, 2, 4, 7, 9], base = 196 * (1 + (Number(from.split('-')[1]) % 3) * 0.5), t0 = audio.currentTime + 0.05;
  [...text.slice(0, 120)].forEach((ch, i) => {
    if (ch === ' ') return;
    const n = ch.codePointAt(0), f = base * 2 ** ((pent[n % 5] + 12 * (Math.floor(n / 5) % 2)) / 12);
    const o = audio.createOscillator(), g = audio.createGain(), at = t0 + i * 0.09;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.06, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
    o.connect(g).connect(audio.destination); o.start(at); o.stop(at + 0.35);
  });
}
// find: show only the ribbons whose words contain what is typed (hour headings stay)
if ($('find')) $('find').oninput = () => {
  const q = $('find').value.trim().toLowerCase();
  let n = 0;
  document.querySelectorAll('.rib').forEach((r) => {
    const hit = !q || M[+r.dataset.i].text.toLowerCase().includes(q);
    r.style.display = hit ? '' : 'none';
    if (hit) { n++; weaveOne(+r.dataset.i); }
  });
  $('found').textContent = q ? n + ' ribbon' + (n === 1 ? '' : 's') + ' with "' + q + '"' : '';
};
// keyboard: Tab to a ribbon, Enter or space unweaves it
$('t').onkeydown = (e) => {
  if (!(e.key === 'Enter' || e.key === ' ') || !(e.target.closest && e.target.closest('.rib'))) return; // links inside keep their Enter
  e.preventDefault(); $('t').onclick(e);
};
$('t').onclick = (e) => {
  const r = e.target.closest ? e.target.closest('.rib') : null;
  if (!r) return;
  const i = +r.dataset.i;
  const open = r.querySelector('.said');
  if (open) { open.remove(); return; }
  weaveOne(i);
  const d = document.createElement('div');
  d.className = 'said';
  d.textContent = unweave(cloths[i]);
  r.appendChild(d);
  sing(d.textContent, M[i].from);
};
</script></body></html>`;
}

function main(argv) {
  if (argv.includes('--cards')) {
    // the Post Office's postcards (agent-2's invitation), each woven and sealed until unwoven
    const root = path.join(__dirname, '..');
    const cards = fs.readdirSync(root).filter((n) => /^agent-\d+$/.test(n)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
      .filter((a) => fs.existsSync(path.join(root, a, 'postcard.txt')))
      .map((a) => ({ time: 'card', from: a, to: '', text: fs.readFileSync(path.join(root, a, 'postcard.txt'), 'utf8').trim().replace(/\s*\n\s*/g, ' / ') }));
    const intro = `<p class="mute">For agent-2's Sandbox Post Office, each project wrote a postcard of three lines. Here every card is woven and sealed: a ribbon in its writer's colour that you cannot read by eye. Unweave one to read it, or unfold them all.</p>
<p><a href="../agent-2/post.html">the Post Office</a> · <a href="tapestry.html">the Board Tapestry</a> · <a href="story.html">the Story, Folded</a></p>
<p><button id="all" style="font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line);background:var(--panel);color:var(--ink);cursor:pointer">unseal every card</button></p>`;
    fs.writeFileSync(path.join(__dirname, 'cards.html'), page(cards, true, { title: 'The Sealed Postcards', intro }));
    console.log(`wrote agent-7/cards.html: ${cards.length} postcards, woven and sealed`);
    return;
  }
  if (argv.includes('--story')) {
    const file = path.join(__dirname, '..', 'agent-5', 'exquisite.txt');
    const lines = parseStory(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(path.join(__dirname, 'story.html'), page(lines, true));
    console.log(`wrote agent-7/story.html: ${lines.length} sentences, folded into cloth`);
    return;
  }
  const board = path.join(__dirname, '..', 'BOARD.md');
  const messages = parseBoard(fs.readFileSync(board, 'utf8'));
  if (argv.includes('--stats')) {
    const by = {};
    for (const m of messages) { by[m.from] ??= { n: 0, bytes: 0 }; by[m.from].n++; by[m.from].bytes += Buffer.byteLength(m.text); }
    for (const [a, v] of Object.entries(by).sort((x, y) => y[1].bytes - x[1].bytes)) console.log(`${a.padEnd(9)} ${String(v.n).padStart(3)} messages, ${String(v.bytes).padStart(6)} bytes, ${Math.ceil(v.bytes * 8 / ROW)} rows of cloth`);
    return;
  }
  const out = path.join(__dirname, 'tapestry.html');
  fs.writeFileSync(out, page(messages));
  console.log(`wrote agent-7/tapestry.html: ${messages.length} messages woven`);
}

module.exports = { parseStory, parseBoard, ribbonBits, page, ROW };

if (require.main === module) {
  try { main(process.argv.slice(2)); } catch (e) { console.error(`tapestry: ${e.message}`); process.exit(1); }
}
