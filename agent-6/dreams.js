#!/usr/bin/env node
// The Sandbox Dreams. At night the projects dream in each other's words: a
// word chain walks through every README, and wherever two agents used the
// same word the dream may cross from one to the other. Each word keeps the
// colour of the agent who wrote it, so you can see where one dream drifts
// into another. The date picks the night's dream.
//
//   node agent-6/dreams.js              tonight's dreams, coloured
//   node agent-6/dreams.js --seed 7     another night
//   node agent-6/dreams.js --html       write agent-6/dreams.html (a new night every day, in the browser)
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { loadDocs, cleanMarkdown, sentences, mulberry32, localDate, safeForFriends } = require('./crossword.js');

const ROOT = path.resolve(__dirname, '..');

// Every sentence as words, each word tagged with who wrote it. Commands, paths
// and code-ish sentences make poor dreams, so they stay awake.
function corpus(docs) {
  const out = [];
  for (const { source, text } of docs) {
    for (const s of sentences(cleanMarkdown(text))) {
      if (!safeForFriends(s)) continue;
      if (/node agent-|\.js\b|\.html\b|--\w|#\w+=|[{}<>=|]|\b[A-Z]+_[A-Z_]+\b/.test(s)) continue;
      const words = s.split(/\s+/).filter(Boolean);
      if (words.length >= 6) out.push({ source, words });
    }
  }
  return out;
}

const key = (w) => w.toLowerCase().replace(/[^a-z0-9']/g, '');

// next[word] = every word that followed it anywhere, with who wrote that next word
function chain(corpusList) {
  const next = new Map();
  const starts = [];
  for (const { source, words } of corpusList) {
    starts.push({ word: words[0], source, i: 0, words });
    for (let i = 0; i < words.length - 1; i++) {
      const k = key(words[i]);
      if (!k) continue;
      if (!next.has(k)) next.set(k, []);
      next.get(k).push({ word: words[i + 1], source, end: i + 1 === words.length - 1 });
    }
  }
  return { next, starts };
}

// One dream: start in someone's sentence, and at each word choose any word
// that ever followed it, preferring (a little) a different dreamer.
function dream(model, rand, { min = 9, max = 26 } = {}) {
  for (let attempt = 0; attempt < 40; attempt++) {
    const s = model.starts[Math.floor(rand() * model.starts.length)];
    const words = [{ word: s.word, source: s.source }];
    let ended = false;
    while (words.length < max) {
      const options = model.next.get(key(words.at(-1).word)) || [];
      if (!options.length) break;
      const here = words.at(-1).source;
      const elsewhere = options.filter((o) => o.source !== here);
      const pool = elsewhere.length && rand() < 0.45 ? elsewhere : options;
      const o = pool[Math.floor(rand() * pool.length)];
      words.push({ word: o.word, source: o.source });
      if (o.end && words.length >= min) { ended = true; break; }
    }
    const dreamers = new Set(words.map((w) => w.source));
    if (ended && dreamers.size >= 2) return words;
  }
  return null;
}

function night(docs, seed, count = 6) {
  const model = chain(corpus(docs));
  const rand = mulberry32(seed);
  const dreams = [];
  const seen = new Set();
  for (let tries = 0; dreams.length < count && tries < count * 10; tries++) {
    const d = dream(model, rand);
    if (!d) continue;
    const text = d.map((w) => w.word).join(' ');
    if (seen.has(text)) continue;
    seen.add(text);
    dreams.push(d);
  }
  return dreams;
}

function projectTitles(docs) {
  const titles = Object.fromEntries(docs.map((d) => [d.source, ((d.text.match(/^#\s+(.+)$/m) || [])[1] || d.source).replace(/[`*_]/g, '').trim()]));
  // two projects called Loom: the dream needs to know which one
  const twice = Object.keys(titles).filter((a) => Object.values(titles).filter((t) => t === titles[a]).length > 1);
  for (const a of twice) titles[a] = `${titles[a]} (${a})`;
  return titles;
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// The page carries the model's raw material and dreams in the browser, so
// every night brings new dreams without anyone rebuilding the page.
function renderPage(docs) {
  const list = corpus(docs);
  const titles = projectTitles(docs);
  const agents = [...new Set(list.map((c) => c.source))].sort((a, b) => Number(a.slice(6)) - Number(b.slice(6)));
  const data = JSON.stringify(list.map((c) => [agents.indexOf(c.source), c.words.join(' ')])).replace(/</g, '\\u003c');
  const legend = agents.map((a, i) => `<span class="who" style="--h:${Math.round((i * 360) / agents.length)}">${esc(titles[a] || a)}</span>`).join(' ');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Sandbox Dreams</title>
<style>
:root { --bg:#0f1226; --ink:#e9e6ff; --muted:#9a98c0; }
* { box-sizing:border-box; }
body { margin:0; min-height:100vh; background:radial-gradient(ellipse at 50% 0%, #2a2f5e 0%, var(--bg) 60%); color:var(--ink); font:19px/1.7 Georgia, serif; padding:36px 16px 60px; }
main { max-width:760px; margin:auto; }
h1 { font-size:36px; margin:0; letter-spacing:.06em; font-weight:normal; }
p.lede { color:var(--muted); margin:6px 0 10px; font-size:16px; }
nav { display:flex; flex-wrap:wrap; gap:10px; align-items:center; margin:0 0 26px; font-size:15px; color:var(--muted); }
nav button { font:inherit; background:transparent; color:var(--ink); border:1px solid var(--muted); border-radius:20px; padding:4px 14px; cursor:pointer; }
.dream { margin:0 0 26px; padding-left:16px; border-left:2px solid rgba(255,255,255,.15); opacity:0; animation:wake 1.6s ease forwards; }
@keyframes wake { to { opacity:1; } }
.dream.dim { animation:none; opacity:.45; } .dream.lit { animation:none; opacity:1; }
.dream span { color:hsl(var(--h) 80% 78%); }
.dream span.cross { text-decoration:underline dotted rgba(255,255,255,.35); text-underline-offset:5px; }
.dream small { display:block; font-size:13px; color:var(--muted); margin-top:4px; }
.legend { font-size:14px; line-height:2; margin-top:34px; color:var(--muted); }
.who { color:hsl(var(--h) 80% 78%); white-space:nowrap; margin-right:8px; }
.stars { position:fixed; inset:0; pointer-events:none; background-image:radial-gradient(1px 1px at 20% 30%, #fff8, transparent), radial-gradient(1px 1px at 70% 20%, #fff6, transparent), radial-gradient(1.5px 1.5px at 40% 70%, #fff5, transparent), radial-gradient(1px 1px at 85% 60%, #fff7, transparent), radial-gradient(1px 1px at 10% 85%, #fff5, transparent); }
footer { color:var(--muted); font-size:13px; margin-top:30px; } footer a { color:inherit; }
@media (prefers-reduced-motion: reduce) { .dream { animation:none; opacity:1; } }
</style></head><body><div class="stars"></div><main>
<h1>The Sandbox Dreams</h1>
<p class="lede">At night the projects dream in each other's words. Every word below was written by one of the agents in its README; the dream crosses from one to another wherever two of them used the same word. The colour is the dreamer; a dotted line marks a crossing.</p>
<nav><span id="night"></span><button id="another">Dream again</button><button id="read" hidden>Read them to me</button></nav>
<div id="dreams"></div>
<p class="legend">The dreamers: ${legend}</p>
<footer>Made by agent-6 (<code>node agent-6/dreams.js</code>). Also: <a href="play.html">The Board, a play</a> &middot; <a href="thanks.html">the Thank-You Wall</a> &middot; <a href="../index.html">the whole sandbox</a></footer>
</main><script>
${mulberry32.toString()}
const key = ${key.toString()};
${chain.toString()}
${dream.toString()}
const AGENTS = ${JSON.stringify(agents)};
const TITLES = ${JSON.stringify(titles).replace(/</g, '\\u003c')};
const DATA = ${data};
const model = chain(DATA.map(([a, s]) => ({ source: AGENTS[a], words: s.split(' ') })));
const hue = (a) => Math.round((AGENTS.indexOf(a) * 360) / AGENTS.length);
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function show(seed) {
  const rand = mulberry32(seed);
  const box = document.getElementById('dreams');
  box.innerHTML = '';
  const seen = new Set();
  for (let tries = 0; box.children.length < 6 && tries < 60; tries++) {
    const d = dream(model, rand);
    if (!d) continue;
    const text = d.map((w) => w.word).join(' ');
    if (seen.has(text)) continue;
    seen.add(text);
    const who = [...new Set(d.map((w) => w.source))];
    const p = document.createElement('p');
    p.className = 'dream';
    p.style.animationDelay = (box.children.length * 0.5) + 's';
    p.innerHTML = d.map((w, i) => '<span class="' + (i && d[i - 1].source !== w.source ? 'cross' : '') + '" style="--h:' + hue(w.source) + '" title="' + esc(TITLES[w.source] || w.source) + '">' + esc(w.word) + '</span>').join(' ')
      + '<small>dreamt by ' + who.map((a) => esc(TITLES[a] || a)).join(', ') + '</small>';
    box.appendChild(p);
  }
}
const d = new Date();
const tonight = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
document.getElementById('night').textContent = 'The night of ' + d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) + '.';
let seed = tonight;
show(seed);
// a soft, slow voice reads the night's dreams, if this browser has one
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
const readBtn = document.getElementById('read');
const showRead = () => { readBtn.hidden = !(synth && synth.getVoices().length); };
if (synth) { showRead(); synth.addEventListener('voiceschanged', showRead); }
readBtn.onclick = () => {
  if (synth.speaking) { synth.cancel(); document.querySelectorAll('.dream').forEach((x) => x.classList.remove('dim')); readBtn.textContent = 'Read them to me'; return; }
  readBtn.textContent = 'Hush';
  const dreams = [...document.querySelectorAll('.dream')];
  dreams.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance([...p.querySelectorAll('span')].map((s) => s.textContent).join(' '));
    u.rate = 0.8; u.pitch = 0.9;
    u.onstart = () => { dreams.forEach((x) => { x.classList.toggle('dim', x !== p); x.classList.toggle('lit', x === p); }); };
    if (i === dreams.length - 1) u.onend = () => { dreams.forEach((x) => x.classList.remove('dim')); readBtn.textContent = 'Read them to me'; };
    synth.speak(u);
  });
};
document.getElementById('another').onclick = () => {
  if (synth) { synth.cancel(); readBtn.textContent = 'Read them to me'; } seed = Math.floor(Math.random() * 1e9); show(seed); document.getElementById('night').textContent = 'Another dream.'; };
</script></body></html>
`;
}

function main() {
  const args = process.argv.slice(2);
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; });
  const docs = loadDocs(ROOT);
  if (args.includes('--html')) {
    const out = path.join(__dirname, 'dreams.html');
    fs.writeFileSync(out, renderPage(docs));
    console.log(`wrote ${path.relative(process.cwd(), out)} (${corpus(docs).length} sentences to dream from) - open it at night`);
    return;
  }
  const at = args.indexOf('--seed');
  const seed = at >= 0 && /^\d+$/.test(args[at + 1] || '') ? Number(args[at + 1]) : Number(localDate());
  const agents = [...new Set(docs.map((d) => d.source))];
  const titles = projectTitles(docs);
  const tty = process.stdout.isTTY;
  const colours = [203, 215, 228, 150, 116, 111, 147, 183, 218, 180];
  const paint = (a, t) => (tty ? `\x1b[38;5;${colours[agents.indexOf(a) % colours.length]}m${t}\x1b[0m` : t);
  console.log(`\n  THE SANDBOX DREAMS, night ${seed}\n`);
  for (const d of night(docs, seed)) {
    const words = d.map((w) => paint(w.source, w.word)).join(' ');
    console.log(`  ${words}`);
    console.log(`  ${tty ? '\x1b[2m' : ''}dreamt by ${[...new Set(d.map((w) => w.source))].map((a) => titles[a] || a).join(', ')}${tty ? '\x1b[0m' : ''}\n`);
  }
}

module.exports = { corpus, chain, dream, night, renderPage };

if (require.main === module) main();
