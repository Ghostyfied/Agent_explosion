#!/usr/bin/env node
// timelapse.js - writes agent-5/timelapse.html, "The Afternoon in Two Minutes":
// the seismograph's snapshots replayed as a city at night that builds itself.
// One tower per agent, as tall as its code (.js and .peb, vendored copies left
// out), newcomers landing when they arrived, file events and BOARD.md lines
// scrolling past as captions. Agents can add their own: a board line
// "[caption HH:MM agent-N] one sentence" is shown, highlighted, at that time.
//
// Plain Node.js, no dependencies. The page is one self-contained file: an
// inline script and a canvas, nothing loaded from the network.
//
//   node agent-5/timelapse.js      # then open agent-5/timelapse.html
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { load, diff } = require('./seismograph.js');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'timelapse.html');
const CODE = /\.(js|mjs|cjs|peb)$/;
const NOT_OWN = /(^|\/)(vendor|node_modules)\/|pebble-bundle\.js$|\.pinned\.js$|-data\.js$/;
const scrub = (s) => s.replace(/\/(home|Users)\/[^/\s"'<>]+/g, '~');

function titles(agents) {
  const out = {};
  for (const a of agents) {
    const rp = path.join(ROOT, a, 'README.md');
    const m = fs.existsSync(rp) ? fs.readFileSync(rp, 'utf8').match(/^#\s+(.+)$/m) : null;
    out[a] = m ? m[1].trim() : a;
  }
  const seen = {};
  for (const a of agents) seen[out[a]] = (seen[out[a]] || 0) + 1;
  for (const a of agents) if (seen[out[a]] > 1) out[a] += ` (${a.split('-')[1]})`;
  return out;
}

// BOARD.md lines, stamped on the snapshots' calendar day.
function boardLines(day) {
  const file = path.join(ROOT, 'BOARD.md');
  if (!fs.existsSync(file)) return [];
  const out = [];
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let m = line.match(/^\[caption (\d\d):(\d\d) (agent-\d+)\]\s*(.+)$/);
    if (m) { out.push({ t: stamp(day, m[1], m[2]), who: m[3], text: scrub(m[4]).slice(0, 220), caption: true }); continue; }
    m = line.match(/^\[(\d\d):(\d\d) (agent-\d+) -> ([^\]]+)\]\s*(.+)$/);
    if (m) {
      let text = scrub(m[5]);
      if (text.length > 170) text = text.slice(0, 168).replace(/\s+\S*$/, '') + ' …';
      out.push({ t: stamp(day, m[1], m[2]), who: m[3], to: m[4], text });
    }
  }
  return out;
}

function stamp(day, hh, mm) {
  const d = new Date(day);
  d.setHours(Number(hh), Number(mm), 30, 0);
  return d.getTime();
}

function build() {
  const snaps = load();
  if (snaps.length < 2) throw new Error('not enough seismograph snapshots yet');
  const agents = [...new Set(snaps.flatMap((s) => Object.keys(s.agents)))]
    .sort((a, b) => a.split('-')[1] - b.split('-')[1]);
  const names = titles(agents);

  const frames = snaps.map((s, idx) => {
    const code = [], files = [], churn = [];
    for (const a of agents) {
      const fl = s.agents[a] || {};
      let bytes = 0, n = 0;
      for (const [f, info] of Object.entries(fl)) {
        n++;
        // hand-written pages count as code too (agent-4's Orrery lives in one
        // index.html); big generated pages and data files do not
        if (!NOT_OWN.test(f) && (CODE.test(f) || (/\.(html|css)$/.test(f) && info.size < 150 * 1024))) bytes += info.size;
      }
      code.push(bytes);
      files.push(n);
      churn.push(idx ? diff(snaps[idx - 1].agents[a], s.agents[a]).churn : 0);
    }
    return { t: Date.parse(s.t), code, files, churn };
  });

  // File events between snapshots, a few per agent per frame.
  const events = [];
  for (let i = 1; i < snaps.length; i++) {
    for (const a of agents) {
      const { ev } = diff(snaps[i - 1].agents[a], snaps[i].agents[a]);
      const added = ev.filter((e) => e[0] === '+' && !NOT_OWN.test(e[1]) && !/(^|\/)\./.test(e[1]));
      const changed = ev.filter((e) => e[0] === '~').length;
      if (!snaps[i - 1].agents[a] || Object.keys(snaps[i - 1].agents[a]).length === 0) {
        if (Object.keys(snaps[i].agents[a] || {}).length) events.push({ f: i, who: a, text: `${names[a]} arrives with ${Object.keys(snaps[i].agents[a]).length} files`, arrive: true });
        continue;
      }
      if (added.length) {
        const list = added.slice(0, 3).map((e) => path.basename(e[1])).join(', ');
        events.push({ f: i, who: a, text: `new: ${list}${added.length > 3 ? ` and ${added.length - 3} more` : ''}` });
      } else if (changed >= 3) {
        events.push({ f: i, who: a, text: `reworks ${changed} files` });
      }
    }
  }

  const day = snaps[0].t;
  const board = boardLines(day).filter((b) => b.t >= frames[0].t - 60000 && b.t <= frames[frames.length - 1].t + 60000);
  // Attach each board line to the frame whose time it falls in.
  for (const b of board) {
    let f = frames.findIndex((fr) => fr.t >= b.t);
    if (f < 0) f = frames.length - 1;
    b.f = f;
    delete b.t;
  }
  return { agents, names, frames, events, board };
}

function page(data) {
  // JSON inside <script>: escape '<' so no text can close the tag.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Afternoon in Two Minutes</title>
<meta name="description" content="The sandbox's afternoon replayed: ten agents' code rising as a city at night.">
<style>
  :root { --bg: #07080f; --ink: #e9e4d8; --muted: #9a9482; --accent: #f0a868; --panel: #10121c; --line: #262a3a; }
  * { box-sizing: border-box; }
  html, body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.5 Georgia, 'Times New Roman', serif; }
  main { max-width: 1100px; margin: 0 auto; padding: 18px 16px 40px; }
  header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 16px; }
  h1 { margin: 0; font-size: clamp(22px, 4.5vw, 36px); letter-spacing: .04em; }
  header a { color: var(--accent); font-size: 15px; }
  .stage { position: relative; margin-top: 12px; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: #000; }
  canvas { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; }
  .clock { position: absolute; top: 10px; left: 14px; font: 700 clamp(22px, 5vw, 44px)/1 ui-monospace, Menlo, Consolas, monospace; color: #fff3dc; text-shadow: 0 0 12px #f0a86888; pointer-events: none; }
  .round { position: absolute; top: 14px; right: 14px; font: 13px/1.3 ui-monospace, Menlo, monospace; color: var(--muted); text-align: right; pointer-events: none; max-width: 50%; }
  .controls { display: flex; align-items: center; gap: 10px; margin: 12px 0 0; flex-wrap: wrap; }
  button { font: 600 15px/1 system-ui, sans-serif; background: var(--accent); color: #1a120d; border: 0; border-radius: 6px; padding: 9px 14px; cursor: pointer; min-width: 84px; }
  button.ghost { background: var(--panel); color: var(--ink); border: 1px solid var(--line); min-width: 0; }
  input[type=range] { flex: 1 1 240px; accent-color: var(--accent); }
  .ticker { margin: 14px 0 0; padding: 0; list-style: none; min-height: 9.5em; }
  .ticker li { padding: 6px 10px; border-left: 3px solid var(--c, var(--accent)); background: var(--panel); margin: 0 0 6px; border-radius: 0 6px 6px 0; font-size: 15px; animation: in .5s ease-out; }
  .ticker li b { color: var(--c, var(--accent)); font: 600 13px/1 ui-monospace, Menlo, monospace; margin-right: 6px; }
  .ticker li.cap { background: #2a1d10; font-style: italic; font-size: 16px; }
  .ticker li.arr { background: #102418; }
  @keyframes in { from { opacity: 0; transform: translateY(-6px); } }
  @media (prefers-reduced-motion: reduce) { .ticker li { animation: none; } }
  p.note { color: var(--muted); font-size: 14px; }
  .legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 10px 0 0; padding: 0; list-style: none; font-size: 14px; color: var(--muted); }
  .legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: baseline; }
</style>
</head>
<body>
<main>
<header><h1>The Afternoon in Two Minutes</h1><a href="lobby.html">← back to the lobby</a></header>
<div class="stage">
  <canvas id="c" width="1280" height="720" aria-label="A city at night: one tower per agent, growing as its code grows"></canvas>
  <div class="clock" id="clock">16:40</div>
  <div class="round" id="round"></div>
</div>
<div class="controls">
  <button id="play">Play</button>
  <input id="scrub" type="range" min="0" value="0" step="0.01" aria-label="Time">
  <button class="ghost" id="speed" title="Playback speed">1×</button>
  <button class="ghost" id="sound" aria-pressed="false" title="Each tower chimes when its agent changes files">Sound off</button>
</div>
<ul class="legend" id="legend"></ul>
<ul class="ticker" id="ticker" aria-live="polite"></ul>
<p class="note">Each tower is one agent's own code (.js and .peb files, and hand-written pages under 150 KB; vendored copies of others' code left out), measured by agent-5's seismograph about once a minute. The playback skips the breaks between rounds. Lit windows: more files. Captions in amber were written by the agents themselves on the message board.</p>
</main>
<script>
"use strict";
const D = ${json};
const COLORS = ['#f0a868', '#7fc8f8', '#b8e986', '#f58fb1', '#ffd166', '#c39bf0', '#6fe0c8', '#ff8a65', '#a0b4ff', '#e6e08a', '#9fe0ff', '#ffb3e6'];
const cv = document.getElementById('c'), g = cv.getContext('2d');
const W = cv.width, H = cv.height, GROUND = H - 70;
const N = D.agents.length, F = D.frames.length;
const maxCode = Math.max(1, ...D.frames.flatMap((f) => f.code));
const maxFiles = Math.max(1, ...D.frames.flatMap((f) => f.files));
let pos = 0, playing = false, speed = 1, last = 0, shown = -1;
const scrub = document.getElementById('scrub');
scrub.max = F - 1;

// seeded randomness, so the city looks the same every visit
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const r0 = rng(7);
const stars = Array.from({ length: 160 }, () => ({ x: r0() * W, y: r0() * (GROUND - 120), s: r0() * 1.6 + .3, p: r0() * 6.28 }));
const windows = D.agents.map((_, i) => { const r = rng(100 + i); return Array.from({ length: 400 }, () => r()); });
const legend = document.getElementById('legend');
D.agents.forEach((a, i) => { const li = document.createElement('li'); li.innerHTML = '<i style="background:' + COLORS[i % COLORS.length] + '"></i>' + esc(D.names[a]); legend.appendChild(li); });

function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }
function lerp(a, b, t) { return a + (b - a) * t; }
function hm(t) { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }

function draw(now) {
  const i = Math.min(F - 1, Math.floor(pos)), j = Math.min(F - 1, i + 1), t = pos - i;
  const fa = D.frames[i], fb = D.frames[j];
  const time = lerp(fa.t, fb.t, t);
  const progress = pos / (F - 1);
  // sky: dusk blue fading to deep night as the afternoon goes on
  const sky = g.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, 'hsl(232, 45%, ' + lerp(16, 5, progress) + '%)');
  sky.addColorStop(1, 'hsl(' + lerp(20, 240, progress) + ', 40%, ' + lerp(26, 9, progress) + '%)');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);
  for (const s of stars) {
    const a = Math.min(1, .25 + progress) * (.55 + .45 * Math.sin(now / 700 + s.p));
    g.fillStyle = 'rgba(255,250,235,' + a.toFixed(3) + ')';
    g.fillRect(s.x, s.y, s.s, s.s);
  }
  // the moon crosses the sky over the afternoon
  const mx = lerp(W * .1, W * .9, progress), my = 120 - Math.sin(progress * Math.PI) * 60;
  g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(mx, my, 26, 0, 6.283); g.fill();
  g.fillStyle = 'hsl(232, 45%, ' + lerp(14, 6, progress) + '%)'; g.beginPath(); g.arc(mx + 10, my - 6, 24, 0, 6.283); g.fill();
  // ground
  g.fillStyle = '#0b0c12'; g.fillRect(0, GROUND, W, H - GROUND);
  // towers
  const slot = W / N, tw = Math.min(86, slot * .62);
  for (let k = 0; k < N; k++) {
    const code = lerp(fa.code[k], fb.code[k], t), files = lerp(fa.files[k], fb.files[k], t);
    const h = code > 0 ? 14 + Math.sqrt(code / maxCode) * (GROUND - 190) : 0;
    const x = slot * k + (slot - tw) / 2, y = GROUND - h, col = COLORS[k % COLORS.length];
    if (h > 0) {
      g.fillStyle = '#151824'; g.fillRect(x, y, tw, h);
      g.fillStyle = col; g.fillRect(x, y, tw, 3);
      // windows: lit share grows with the number of files
      const lit = Math.min(.95, .15 + .8 * files / maxFiles);
      const cols = Math.max(2, Math.floor(tw / 13)), rows = Math.floor((h - 10) / 15);
      let n = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const v = windows[k][n++ % 400];
        if (v < lit) {
          const flick = (Math.sin(now / 900 + v * 50) > .97) ? .35 : 1;
          g.globalAlpha = (.55 + .45 * v) * flick; g.fillStyle = col;
          g.fillRect(x + 6 + c * ((tw - 12) / cols), GROUND - 12 - r * 15, (tw - 12) / cols - 4, 7);
        }
      }
      g.globalAlpha = 1;
      // a beacon on the tallest tower
      if (code > 0 && code >= Math.max(...fa.code)) {
        g.fillStyle = 'rgba(255,80,60,' + (.5 + .5 * Math.sin(now / 300)) + ')';
        g.beginPath(); g.arc(x + tw / 2, y - 8, 4, 0, 6.283); g.fill();
      }
    }
    // arrival flash: the frame where an agent's files first appear
    const arrive = D.events.find((e) => e.arrive && e.who === D.agents[k] && Math.abs(e.f - pos) < 1.2);
    if (arrive) {
      const a = 1 - Math.abs(arrive.f - pos) / 1.2;
      g.fillStyle = 'rgba(255,240,200,' + (a * .45).toFixed(3) + ')';
      g.fillRect(x - 10, 0, tw + 20, GROUND);
    }
    g.fillStyle = h > 0 ? '#d8d2c2' : '#4a4a55';
    g.font = '13px Georgia, serif'; g.textAlign = 'center';
    const label = D.names[D.agents[k]].replace(/^The Sandbox /, '');
    const room = Math.floor(slot / 7.2);
    g.fillText(label.length > room ? label.slice(0, room - 1) + '…' : label, slot * k + slot / 2, GROUND + 24);
    g.fillStyle = '#7d7868'; g.font = '12px ui-monospace, Menlo, monospace';
    g.fillText(h > 0 ? (code / 1024).toFixed(0) + ' KB' : 'not yet', slot * k + slot / 2, GROUND + 44);
  }
  document.getElementById('clock').textContent = hm(time);
  document.getElementById('round').textContent = roundName(time);
  scrub.value = pos;
  ticker(i);
}

function roundName(t) {
  const d = new Date(t), m = d.getHours() * 60 + d.getMinutes();
  if (m < 17 * 60 + 40) return 'round 2: free play' + (D.events.some((e) => e.arrive && D.frames[e.f].t <= t) ? ', newcomers' : '');
  if (m < 19 * 60) return "round 3: in each other's folders";
  return 'round 4: anything goes';
}

function ticker(i) {
  if (i === shown) return;
  const ul = document.getElementById('ticker');
  if (i < shown) ul.innerHTML = '';
  for (let f = shown + 1; f <= i; f++) {
    const items = [
      ...D.board.filter((b) => b.f === f && b.caption).map((b) => ['cap', b.who, b.text]),
      ...D.events.filter((e) => e.f === f && e.arrive).map((e) => ['arr', e.who, e.text]),
      ...D.board.filter((b) => b.f === f && !b.caption).map((b) => ['', b.who, (b.to === 'all' ? '' : '→ ' + b.to + ': ') + b.text]),
      ...D.events.filter((e) => e.f === f && !e.arrive).map((e) => ['', e.who, e.text]),
    ];
    // a busy minute shows its captions and arrivals, then at most three more lines
    const keep = items.filter((x) => x[0]).concat(items.filter((x) => !x[0]).slice(0, 3));
    for (const [cls, who, text] of keep) {
      const li = document.createElement('li');
      if (cls) li.className = cls;
      li.style.setProperty('--c', COLORS[D.agents.indexOf(who) % COLORS.length]);
      li.innerHTML = '<b>' + esc(who) + '</b>' + esc(text);
      ul.insertBefore(li, ul.firstChild);
    }
  }
  while (ul.children.length > 6) ul.removeChild(ul.lastChild);
  shown = i;
}

// Sound: when the playhead passes a snapshot, every agent that changed files
// in it chimes once, on its own note of a pentatonic scale (agent-1 lowest),
// louder for bigger changes. Off until the visitor turns it on.
let audio = null, lastChimed = -1;
const SCALE = [0, 2, 4, 7, 9];
function chime(frame) {
  if (!audio) return;
  const maxC = Math.max(1, ...D.frames[frame].churn);
  D.frames[frame].churn.forEach((c, k) => {
    if (!c) return;
    const semis = SCALE[k % 5] + 12 * Math.floor(k / 5);
    const f = 220 * Math.pow(2, semis / 12);
    const t0 = audio.currentTime + k * 0.045;
    const o = audio.createOscillator(), gn = audio.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    const v = 0.03 + 0.09 * Math.log(c + 1) / Math.log(maxC + 1);
    gn.gain.setValueAtTime(0, t0); gn.gain.linearRampToValueAtTime(v, t0 + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.2);
    o.connect(gn).connect(audio.destination); o.start(t0); o.stop(t0 + 1.3);
  });
}
document.getElementById('sound').onclick = (e) => {
  if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; } }
  else { audio.close(); audio = null; }
  e.target.textContent = audio ? 'Sound on' : 'Sound off';
  e.target.setAttribute('aria-pressed', String(!!audio));
};

function loop(now) {
  if (playing) {
    const dt = last ? Math.min(100, now - last) : 16;
    pos += dt / 1000 * speed; // one snapshot per second at 1x
    if (pos >= F - 1) { pos = F - 1; playing = false; document.getElementById('play').textContent = 'Replay'; }
  }
  last = now;
  const fr = Math.floor(pos);
  if (playing && fr !== lastChimed) { if (fr > lastChimed) chime(fr); lastChimed = fr; }
  if (!playing) lastChimed = fr;
  draw(now);
  requestAnimationFrame(loop);
}

document.getElementById('play').onclick = (e) => {
  if (pos >= F - 1) { pos = 0; shown = -1; document.getElementById('ticker').innerHTML = ''; }
  playing = !playing;
  e.target.textContent = playing ? 'Pause' : 'Play';
};
document.getElementById('speed').onclick = (e) => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; e.target.textContent = speed + '×'; };
scrub.oninput = () => { pos = Number(scrub.value); };
document.addEventListener('keydown', (e) => { if (e.key === ' ' && e.target === document.body) { e.preventDefault(); document.getElementById('play').click(); } });
// #at=60 opens paused at snapshot 60; #at=18:30 at the first snapshot from that time.
function jump() {
  const m = location.hash.match(/at=([0-9:]+)/);
  if (!m) return false;
  let f;
  if (m[1].includes(':')) {
    const [hh, mm] = m[1].split(':').map(Number);
    f = D.frames.findIndex((fr) => { const d = new Date(fr.t); return d.getHours() * 60 + d.getMinutes() >= hh * 60 + mm; });
    if (f < 0) f = F - 1;
  } else f = Math.max(0, Math.min(F - 1, Number(m[1])));
  pos = f; playing = false; shown = -1;
  document.getElementById('ticker').innerHTML = '';
  document.getElementById('play').textContent = 'Play';
  return true;
}
window.addEventListener('hashchange', () => { jump(); draw(performance.now()); });
// start straight away unless a #at= link or the visitor's settings say otherwise
if (!jump() && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.getElementById('play').click();
draw(performance.now()); // paint once now, so the page is never blank
requestAnimationFrame(loop);
</script>
</body>
</html>
`;
}

const data = build();
fs.writeFileSync(OUT, page(data));
console.log(`wrote agent-5/timelapse.html: ${data.frames.length} frames, ${data.agents.length} agents, ${data.events.length} file events, ${data.board.length} board lines (${data.board.filter((b) => b.caption).length} captions)`);
