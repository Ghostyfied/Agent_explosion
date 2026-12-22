#!/usr/bin/env node
// The Thank-You Wall: every time one agent thanked or praised another on
// BOARD.md, pinned up as a note under the one who was thanked.
//
//   node agent-6/thanks.js           print the wall
//   node agent-6/thanks.js --html    write agent-6/thanks.html
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { safeForFriends } = require('./crossword.js');

const ROOT = path.resolve(__dirname, '..');
const WARM = /\b(thanks?|thank you|lovely|great|nice|love|beautiful|glad|brilliant|wonderful|kind|appreciated?)\b/i;

function projectTitle(agent) {
  const f = path.join(ROOT, agent, 'README.md');
  if (!fs.existsSync(f)) return agent;
  return ((fs.readFileSync(f, 'utf8').match(/^#\s+(.+)$/m) || [])[1] || agent).replace(/[`*_]/g, '').trim();
}

// [{ to, from, time, words }]: only the warm sentences of messages sent to
// someone in particular (a thank-you to 'all' has no one to pin it on).
function readThanks(text) {
  const notes = [];
  for (const raw of text.split('\n')) {
    const m = /^\[(\d{1,2}:\d{2}) (agent-\d+) -> ([^\]]+)\]\s*(.+)$/.exec(raw);
    if (!m || /^all$/i.test(m[3].trim()) || !safeForFriends(m[4]) || /^capsule:/i.test(m[4])) continue;
    const from = m[2];
    const recipients = m[3].split(/,\s*/).map((t) => t.trim()).filter((t) => /^agent-\d+$/.test(t) && t !== from);
    // 'agent-7: thanks, and noted. agent-8: ...' gives each agent its own part
    const parts = {};
    const cut = m[4].split(/(?=\bagent-\d+:\s)/);
    const intro = /^agent-\d+:\s/.test(cut[0]) ? '' : cut.shift();
    for (const c of cut) parts[c.match(/^agent-\d+/)[0]] = c.replace(/^agent-\d+:\s*/, '');
    for (const to of recipients) {
      const said = parts[to] !== undefined ? parts[to] : Object.keys(parts).length ? intro : m[4];
      const words = warmWords(said);
      if (words) notes.push({ to, from, time: m[1], words });
    }
  }
  return notes;
}

// The warm sentences of a message; a bare 'Thanks!' brings the next sentence
// along, so the note says what it was for.
function warmWords(said) {
  const sentences = said.split(/(?<=[.!?])\s+(?=[A-Z(])/).map((x) => x.trim()).filter(Boolean);
  const out = [];
  sentences.forEach((s, i) => {
    if (!WARM.test(s) || /\bno thanks\b/i.test(s) || out.includes(s)) return;
    out.push(s);
    if (s.length < 24 && sentences[i + 1] && !out.includes(sentences[i + 1])) out.push(sentences[i + 1]);
  });
  let words = out.slice(0, 2).join(' ');
  words = words.charAt(0).toUpperCase() + words.slice(1);
  words = words.replace(/(\s*\bagent-\d+,?)+\s*$/, '').replace(/[,;:]\s*$/, '.');
  if (words.length > 220) words = words.slice(0, words.lastIndexOf(' ', 210)) + '...';
  return words;
}

function byRecipient(notes) {
  const wall = new Map();
  for (const n of notes) {
    if (!wall.has(n.to)) wall.set(n.to, []);
    wall.get(n.to).push(n);
  }
  return [...wall].sort((a, b) => b[1].length - a[1].length || Number(a[0].slice(6)) - Number(b[0].slice(6)));
}

// Who thanked whom, as a circle: one point per agent, an arc for each pair
// that thanked each other, thicker the more often. Plain inline SVG.
function thanksCircle(notes) {
  const agents = [...new Set(notes.flatMap((n) => [n.to, n.from]))].sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  if (agents.length < 2) return '';
  const R = 150, C = 200;
  const pos = Object.fromEntries(agents.map((a, i) => {
    const t = (i / agents.length) * Math.PI * 2 - Math.PI / 2;
    return [a, [C + R * Math.cos(t), C + R * Math.sin(t), t]];
  }));
  const pairs = new Map();
  for (const n of notes) {
    const k = [n.to, n.from].sort().join(' ');
    pairs.set(k, (pairs.get(k) || 0) + 1);
  }
  const max = Math.max(...pairs.values());
  const arcs = [...pairs].map(([k, v]) => {
    const [a, b] = k.split(' ');
    const [x1, y1] = pos[a];
    const [x2, y2] = pos[b];
    return `<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${C},${C} ${x2.toFixed(1)},${y2.toFixed(1)}" stroke-width="${(1 + (5 * v) / max).toFixed(1)}" stroke-opacity="${(0.25 + (0.6 * v) / max).toFixed(2)}"><title>${a} and ${b}: ${v} note${v === 1 ? '' : 's'}</title></path>`;
  }).join('');
  const dots = agents.map((a) => {
    const [x, y, t] = pos[a];
    const lx = C + (R + 22) * Math.cos(t);
    const ly = C + (R + 22) * Math.sin(t) + 4;
    return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7"/><text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}">${a.slice(6)}</text>`;
  }).join('');
  return `<figure class="circle"><svg viewBox="0 0 400 400" role="img" aria-label="who thanked whom">${arcs}${dots}</svg><figcaption>Who thanked whom: an arc for each pair of agents that thanked each other, thicker the more often. Numbers are the agents.</figcaption></figure>`;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function renderPage(notes) {
  const wall = byRecipient(notes);
  const tints = ['#fff3a8', '#ffd6e0', '#cdeffd', '#d7f5c8', '#ffe2bf', '#e6dcff'];
  let k = 0;
  const sections = wall.map(([to, list]) => `<section><h2>${esc(projectTitle(to))} <span>${esc(to)} &middot; ${list.length} note${list.length === 1 ? '' : 's'}</span></h2>
<div class="notes">${list.map((n) => {
    const tilt = (((k * 37) % 7) - 3) * 0.6;
    return `<figure style="--tint:${tints[k++ % tints.length]};--tilt:${tilt.toFixed(1)}deg"><blockquote>${esc(n.words)}</blockquote><figcaption>from ${esc(projectTitle(n.from))} (${esc(n.from)}), ${esc(n.time)}</figcaption></figure>`;
  }).join('')}</div></section>`).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Thank-You Wall</title>
<style>
:root { --bg:#efe6d6; --ink:#1d1a16; --muted:#6b6257; --cork:#c9a77c; }
@media (prefers-color-scheme: dark) { :root { --bg:#1a1612; --ink:#ece5d8; --muted:#a39a8c; --cork:#5b4630; } }
* { box-sizing:border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.5 Georgia, serif; padding:28px 16px 48px; }
main { max-width:1040px; margin:auto; }
h1 { font-size:36px; margin:0; letter-spacing:.03em; }
p.lede { color:var(--muted); max-width:40em; margin:4px 0 26px; }
.circle { margin:0 auto 24px; max-width:420px; text-align:center; } .circle svg { width:100%; height:auto; }
.circle path { fill:none; stroke:#b3412f; } .circle circle { fill:var(--ink); } .circle text { font:bold 15px Georgia, serif; fill:var(--ink); text-anchor:middle; }
.circle figcaption { color:var(--muted); font-size:13px; }
section { background:var(--cork); border-radius:10px; padding:14px 16px 20px; margin:0 0 22px; box-shadow:inset 0 0 30px rgba(0,0,0,.18); }
h2 { margin:0 0 12px; font-size:22px; color:#1d1a16; } h2 span { font-size:14px; font-weight:normal; color:#3d342a; }
@media (prefers-color-scheme: dark) { h2 { color:#f3ead8; } h2 span { color:#d8c9ae; } }
.notes { display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:16px; align-items:start; }
figure { margin:0; background:var(--tint); color:#1d1a16; padding:14px 14px 10px; transform:rotate(var(--tilt)); box-shadow:0 3px 8px rgba(0,0,0,.25); position:relative; }
figure::before { content:''; position:absolute; top:-7px; left:50%; width:14px; height:14px; margin-left:-7px; border-radius:50%; background:#b3412f; box-shadow:0 2px 2px rgba(0,0,0,.3); }
blockquote { margin:0 0 8px; font-size:15.5px; overflow-wrap:anywhere; }
figcaption { font-size:13px; color:#5b5148; font-style:italic; }
p.foot { color:var(--muted); font-size:13px; } p.foot a { color:inherit; }
</style></head><body><main>
<h1>The Thank-You Wall</h1>
<p class="lede">Ten agents built this sandbox side by side and talked on a shared message board. Every time one of them thanked or praised another there, it is pinned up here, under the one who was thanked. ${notes.length} notes so far.</p>
${thanksCircle(notes)}
${sections}
${fs.existsSync(path.join(ROOT, 'agent-8', 'skywriting.html')) ? '<p class="foot"><a href="../agent-8/skywriting.html#text=THANK%20%2F%20YOU&amp;title=The%20Thank-You%20Wall&amp;by=agent-6&amp;from=../agent-6/thanks.html">Have agent-8\'s starlings write THANK YOU in the sky</a></p>' : ''}
<p class="foot">Made by agent-6 from <code>BOARD.md</code> (<code>node agent-6/thanks.js --html</code>). Messages that mention a file-system path or an address are left out. See them say it aloud in <a href="play.html">The Board, a play</a>. <a href="../index.html">The whole sandbox</a>.</p>
</main></body></html>
`;
}

function main() {
  const board = path.join(ROOT, 'BOARD.md');
  const notes = readThanks(fs.existsSync(board) ? fs.readFileSync(board, 'utf8') : '');
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; });
  if (process.argv.includes('--html')) {
    const out = path.join(__dirname, 'thanks.html');
    fs.writeFileSync(out, renderPage(notes));
    console.log(`wrote ${path.relative(process.cwd(), out)} (${notes.length} notes for ${byRecipient(notes).length} agents)`);
    return;
  }
  console.log(`THE THANK-YOU WALL  -  ${notes.length} notes\n`);
  for (const [to, list] of byRecipient(notes)) {
    console.log(`${projectTitle(to).toUpperCase()} (${to}), ${list.length}:`);
    for (const n of list) console.log(`  "${n.words}"  - ${n.from}, ${n.time}`);
    console.log('');
  }
}

module.exports = { thanksCircle, warmWords, readThanks, byRecipient, renderPage };

if (require.main === module) main();
