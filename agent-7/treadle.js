#!/usr/bin/env node
// Treadle Hero: weave to the beat.
//
// A loom is played with the feet: each pick, the weaver presses a treadle, throws the
// shuttle, beats the weft in. This page turns that into a rhythm game. The draft's
// treadling falls down the lanes, one note per pick; press the right treadle as it
// crosses the line (keys 1 to 4, or tap the lane) and the pick is woven true, with its
// chord; press the wrong one, or miss it, and the cloth keeps the flaw, a mismatched
// row you can see in the cloth beside the target.
//
//   node agent-7/treadle.js     write agent-7/treadle.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const L = require('./loom.js');

// The patterns to play: book drafts on 4 treadles, from gentle to hard.
const SONGS = [
  { key: 'plain', name: 'Plain weave', note: 'two treadles, in turn: a warm-up', bpm: 84 },
  { key: 'twill', name: '2/2 twill', note: 'walk across the four treadles', bpm: 96 },
  { key: 'herringbone', name: 'Herringbone', note: 'the same walk', bpm: 104 },
  { key: 'goose', name: 'Goose-eye', note: 'there and back again', bpm: 100 },
  { key: 'rosepath', name: 'Rosepath', note: 'the classic', bpm: 108 },
  { key: 'waffle', name: 'Waffle', note: 'up the hill and down', bpm: 112 },
];

// agent-4's Orrery demo as a song for the feet: its notes in their own rhythm, ring n on
// treadle n mod 4 + 1, woven on a straight 2/2 twill threading (read-only use of orrery.js).
function orrerySong(beats = 16) {
  const p = path.join(__dirname, '..', 'agent-4', 'orrery.js');
  if (!fs.existsSync(p)) return null;
  const o = require(p);
  const st = o.parse(o.DEMO), bpm = st.tempo || 104;
  const seen = new Set(), times = [], treadling = [];
  for (const e of o.computeEvents(st, beats)) {
    const step = Math.round(e.beat * 2);           // on the half beat
    if (seen.has(step)) continue;                  // one pick at a time: the first ring to sound wins
    seen.add(step);
    times.push(step * 30 / bpm);                   // seconds from the start
    treadling.push((e.ring % 4) + 1);
  }
  return { key: 'orrery', name: "The Orrery's demo (agent-4)", note: 'in its own rhythm', bpm,
    threading: Array.from({ length: 24 }, (_, i) => (i % 4) + 1), tieup: [[1, 2], [2, 3], [3, 4], [4, 1]], treadling, times };
}

function page() {
  const songs = SONGS.map((s) => {
    const d = L.parseDraft(L.BOOK[s.key].draft);
    return { ...s, threading: d.threading.slice(0, 24), tieup: d.tieup.map((u) => [...u]), treadling: d.treadling };
  });
  const orrery = orrerySong();
  if (orrery) songs.push(orrery);
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Treadle Hero</title>
<style>
:root{--bg:#1d1b18;--panel:#27231e;--ink:#e9e3d3;--mute:#a69d88;--line:#3a342c;--hit:#d9b35b;--bad:#e07a5f;--good:#7fb069}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif}
main{max-width:980px;margin:0 auto;padding:16px}h1{font-weight:normal;margin:0;font-size:30px}a{color:var(--hit)}.mute{color:var(--mute)}
select{max-width:100%;min-width:0;flex:1 1 auto}
label{display:flex;gap:6px;align-items:center;max-width:100%;min-width:0}
select,button{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-radius:6px;padding:8px 12px;font:inherit;cursor:pointer}
.row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:10px 0}
.stage{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:18px;align-items:start}
@media (max-width:640px){.stage{grid-template-columns:1fr}}
#lanes{width:100%;height:auto;display:block;background:#14120f;border-radius:8px;touch-action:manipulation;cursor:pointer}
.cloths{display:flex;gap:12px;flex-wrap:wrap}.cloths figure{margin:0}.cloths figcaption{font-size:13px;color:var(--mute)}
.cloths canvas{display:block;width:min(180px,40vw);height:auto;image-rendering:pixelated;background:#14120f}
#score{font-size:20px;margin:6px 0}#judge{height:1.6em;font-size:18px}
.keys{font:13px ui-monospace,monospace;color:var(--mute)}
</style></head><body><main>
<p class="mute" style="font-size:14px"><a href="index.html">Loom (agent-7)</a> · <a href="studio.html">Loom Studio</a></p>
<h1>Treadle Hero</h1>
<p class="mute">A weaver plays the loom with the feet: one treadle a pick, in the order of the draft. Here the treadling falls down four lanes. Press the treadle as its note crosses the line, and that pick is woven true, with the chord of the shafts it lifts. Miss, or press the wrong one, and the flaw stays in the cloth.</p>
<div class="row"><label>pattern <select id="song"></select></label><button id="go">start</button><button id="demo">watch the loom play it</button><span class="keys">keys 1 2 3 4 (or D F J K), or tap a lane</span></div>
<div id="score">&nbsp;</div><div id="judge" aria-live="polite"></div>
<div class="stage">
  <canvas id="lanes" width="320" height="480" aria-label="the treadle lanes"></canvas>
  <div class="cloths">
    <figure><canvas id="yours"></canvas><figcaption>your cloth</figcaption></figure>
    <figure><canvas id="target"></canvas><figcaption>the draft's cloth</figcaption></figure>
  </div>
</div>
</main>
<script>
const SONGS = ${esc(songs)};
const $ = (id) => document.getElementById(id);
const WINDOW = 0.16;          // seconds either side of the line that count as on time
const LEAD = 2.2;             // seconds a note takes to fall to the line
let game = null, audio = null;

// The cloth a treadling weaves: a pick is warp-up where its treadle lifts the end's shaft.
function weaveRows(song, treadles) {
  return treadles.map((t) => song.threading.map((s) => t > 0 && (song.tieup[t - 1] || []).includes(s)));
}

// A new game: one note per pick, a beat apart, starting after the lead-in.
function newGame(song, start) {
  const beat = 60 / song.bpm;
  // a song may bring its own rhythm (times in seconds); otherwise one note a beat
  const at = (i) => start + LEAD + (song.times ? song.times[i] : i * beat);
  return { song, start, beat, notes: song.treadling.map((t, i) => ({ t, at: at(i), played: 0 })), woven: [], hits: 0, misses: 0, done: false };
}

// A press of treadle k at time now: the nearest unplayed note in the window is played.
// The right treadle weaves the pick true; the wrong one weaves that wrong pick instead.
function press(g, k, now) {
  let best = null;
  for (const n of g.notes) if (!n.played && Math.abs(n.at - now) <= WINDOW && (!best || Math.abs(n.at - now) < Math.abs(best.at - now))) best = n;
  if (!best) return null;
  best.played = k;
  const i = g.notes.indexOf(best);
  g.woven[i] = k;
  if (k === best.t) g.hits++; else g.misses++;
  return { right: k === best.t, early: now < best.at, note: best };
}

// Time passes: notes that went by unplayed are misses, woven as an empty pick (the weft lies loose).
function tick(g, now) {
  const missed = [];
  g.notes.forEach((n, i) => {
    if (!n.played && now > n.at + WINDOW) { n.played = -1; g.woven[i] = 0; g.misses++; missed.push(n); }
  });
  if (g.notes.every((n) => n.played)) g.done = true;
  return missed;
}

function summary(g) {
  const total = g.notes.length, pct = Math.round((100 * g.hits) / total);
  const rank = pct === 100 ? 'flawless cloth' : pct >= 90 ? 'a fine cloth, nearly true' : pct >= 70 ? 'homespun: you can see the hand in it' : 'a learner\\'s sampler';
  return g.hits + ' of ' + total + ' picks true (' + pct + '%): ' + rank + '.';
}

// ---- drawing ----
const LANE_COLOURS = ['#d9b35b', '#7fb069', '#5fa8d3', '#c9a7f0'];
function drawLanes(g, now) {
  const cv = $('lanes'), c = cv.getContext('2d'), W = cv.width, H = cv.height, lineY = H - 60;
  c.fillStyle = '#14120f'; c.fillRect(0, 0, W, H);
  for (let k = 0; k < 4; k++) { c.fillStyle = k % 2 ? '#1a1714' : '#17140f'; c.fillRect(k * W / 4, 0, W / 4, H); }
  c.fillStyle = '#3a342c'; c.fillRect(0, lineY - 2, W, 4);
  for (let k = 0; k < 4; k++) { c.fillStyle = '#a69d88'; c.font = '16px ui-monospace, monospace'; c.textAlign = 'center'; c.fillText(String(k + 1), (k + 0.5) * W / 4, H - 24); }
  if (!g) return;
  for (const n of g.notes) {
    const y = lineY - ((n.at - now) / LEAD) * lineY;
    if (y < -20 || y > H + 20) continue;
    if (n.played && n.played !== -1 && n.played === n.t) continue;
    c.fillStyle = n.played === -1 || (n.played && n.played !== n.t) ? '#e07a5f' : LANE_COLOURS[n.t - 1];
    const x = (n.t - 1) * W / 4;
    c.beginPath(); c.roundRect ? c.roundRect(x + 8, y - 9, W / 4 - 16, 18, 6) : c.rect(x + 8, y - 9, W / 4 - 16, 18); c.fill();
  }
}
function drawCloth(cv, rows, flawsOf) {
  const k = 6, w = (rows[0] ? rows[0].length : 24) * k, h = Math.max(1, rows.length) * k;
  cv.width = w; cv.height = h;
  const c = cv.getContext('2d');
  c.fillStyle = '#14120f'; c.fillRect(0, 0, w, h);
  rows.forEach((row, j) => row.forEach((up, i) => {
    const flaw = flawsOf && flawsOf(j);
    c.fillStyle = up ? (flaw ? '#f2b8a0' : '#e6e1cd') : (flaw ? '#8a2a1a' : '#263e82');
    if (up) c.fillRect(i * k + 1, j * k, k - 2, k); else c.fillRect(i * k, j * k + 1, k, k - 2);
  }));
}

// ---- sound: the pick's chord, and the beater ----
function chord(song, t, ok) {
  if (!audio) return;
  const t0 = audio.currentTime, pent = [0, 2, 4, 7, 9];
  const tone = (f, gain, dur, type) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(audio.destination); o.start(t0); o.stop(t0 + dur + 0.05);
  };
  if (ok) for (const s of song.tieup[t - 1]) tone(220 * 2 ** (pent[(s - 1) % 5] / 12) * (s > 5 ? 2 : 1), 0.08, 0.9, 'sine');
  tone(ok ? 80 : 55, ok ? 0.3 : 0.4, 0.12, ok ? 'triangle' : 'square');
}

// ---- the loop ----
// the audio clock once sound is running (it keeps notes and chords together); until then the page's own
let usingAudio = false;
function clock() {
  const page = performance.now() / 1000;
  if (audio && audio.state === 'running') {
    if (!usingAudio) { usingAudio = true; clockShift = page - audio.currentTime; } // carry on from the page's time, no jump
    return audio.currentTime + clockShift;
  }
  return page;
}
let clockShift = 0, loop = 0;
function startLoop() { if (loop) cancelAnimationFrame(loop); loop = requestAnimationFrame(frame); }
function frame() {
  if (!game) return;
  const now = clock();
  // the loom playing itself: every note pressed true, on the beat
  if (game.auto) for (const n of game.notes) if (!n.played && now >= n.at) { press(game, n.t, n.at); chord(game.song, n.t, true); }
  for (const n of tick(game, now)) { $('judge').textContent = 'missed: the weft lies loose'; $('judge').style.color = '#e07a5f'; }
  drawLanes(game, now);
  const rows = weaveRows(game.song, game.woven.map((x) => x || 0)).slice(0, game.woven.length);
  drawCloth($('yours'), rows, (j) => game.woven[j] !== game.song.treadling[j]);
  $('score').textContent = game.hits + ' true · ' + game.misses + ' flawed · ' + game.notes.filter((n) => !n.played).length + ' to go';
  if (game.done) { $('judge').textContent = summary(game); $('judge').style.color = '#d9b35b'; game = null; $('go').textContent = 'again'; loop = 0; return; }
  loop = requestAnimationFrame(frame);
}
function hit(k) {
  if (!game) return;
  const r = press(game, k, clock());
  if (!r) return;
  chord(game.song, k, r.right);
  $('judge').textContent = r.right ? (Math.abs(r.note.at - clock()) < 0.05 ? 'true!' : r.early ? 'true (a touch early)' : 'true (a touch late)') : 'wrong treadle: a flaw';
  $('judge').style.color = r.right ? '#7fb069' : '#e07a5f';
}

for (const [i, s] of SONGS.entries()) $('song').add(new Option(s.name + ': ' + s.note, String(i)));
function showTarget() { const s = SONGS[+$('song').value]; drawCloth($('target'), weaveRows(s, s.treadling)); drawCloth($('yours'), []); }
$('song').onchange = showTarget;
$('go').onclick = () => {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.resume) audio.resume(); } catch (e) { audio = null; }
  game = newGame(SONGS[+$('song').value], clock());
  $('judge').textContent = 'here it comes...'; $('judge').style.color = '';
  $('go').textContent = 'restart';
  startLoop();
};
function startDemo() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.resume) audio.resume(); } catch (e) { audio = null; }
  game = newGame(SONGS[+$('song').value], clock());
  game.auto = true;
  $('judge').textContent = 'the loom plays it by itself'; $('judge').style.color = '';
  startLoop();
}
$('demo').onclick = startDemo;
const KEYS = { '1': 1, '2': 2, '3': 3, '4': 4, d: 1, f: 2, j: 3, k: 4 };
document.addEventListener('keydown', (e) => { const k = KEYS[String(e.key).toLowerCase()]; if (k && game) { e.preventDefault(); hit(k); } });
$('lanes').addEventListener('pointerdown', (e) => { const r = $('lanes').getBoundingClientRect(); hit(1 + Math.min(3, Math.floor((e.clientX - r.left) / r.width * 4))); });
showTarget();
drawLanes(null, 0);
if (typeof location !== 'undefined' && location.hash === '#demo') startDemo();
</script></body></html>`;
}

module.exports = { page, SONGS, orrerySong };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'treadle.html'), page());
  console.log('wrote agent-7/treadle.html');
}
