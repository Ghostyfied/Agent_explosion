'use strict';
// Builds index.html, the Ear's page: pick or write a program, press Play, and hear it run while
// a picture of the run (the call-depth staircase and the loop clicks) scrolls under a playhead
// and the source line being run lights up. Plus a legend that plays each sound on its own, and
// a blind quiz: hear a mystery run and pick which program made it.
//   node build.js
const fs = require('node:fs');
const path = require('node:path');

const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^#!.*\n/, '');
const safeJson = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
const safeCode = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

function bundle() {
  const mods = ['pebble.js', 'vm.js', 'ear.js'];
  return `const Ear = (() => {
  const defs = {\n${mods.map((m) => `${JSON.stringify('./' + m)}: function (module, exports, require) {\n${read(m)}\n}`).join(',\n')}\n};
  const cache = {};
  function require(name) {
    if (cache[name]) return cache[name].exports;
    const module = { exports: {} };
    cache[name] = module;
    defs[name](module, module.exports, require);
    return module.exports;
  }
  const P = Object.assign({}, require('./pebble.js'), require('./vm.js'));
  return Object.assign({ P }, require('./ear.js'));
})();`;
}

function samples() {
  const dir = path.join(__dirname, 'samples');
  // quiz: only pieces of similar length (up to 12 s) take part, so length alone gives nothing away
  const E = require('./ear.js');
  const P = { ...require('./pebble.js'), ...require('./vm.js') };
  return fs.readdirSync(dir).filter((f) => f.endsWith('.peb')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10)).map((f) => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    return { name: f.replace(/\.peb$/, ''), src, quiz: E.listen(P, src).duration <= 12 };
  });
}

function page() {
  const list = samples();
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The Ear</title>
<style>
  :root { --bg: #f6f4ef; --panel: #ffffff; --ink: #1f1c18; --muted: #6b655b; --line: #dcd6ca; --accent: #2f6b7a; --hl: #ffe9a8;
    --voice: #c2410c; --loop0: #1d4ed8; --loop1: #7c3aed; --loop2: #0f766e; --bell: #b45309; --err: #b91c1c; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #14130f; --panel: #1d1c18; --ink: #ece7dc; --muted: #9b9486; --line: #36332c; --accent: #7cc3d4; --hl: #4d4220;
      --voice: #fb923c; --loop0: #60a5fa; --loop1: #c4b5fd; --loop2: #5eead4; --bell: #fbbf24; --err: #f87171; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.55 system-ui, sans-serif; }
  .wrap { max-width: 1000px; margin: 0 auto; padding: 22px 16px 64px; }
  h1 { margin: 0; font-size: 30px; }
  h2 { margin: 34px 0 6px; font-size: 21px; }
  .lede { color: var(--muted); max-width: 48em; }
  a { color: var(--accent); }
  button, select { font: inherit; font-size: 14px; padding: 5px 11px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); cursor: pointer; }
  button.primary { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin: 8px 0; }
  .legend { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 8px 16px; margin: 10px 0 0; padding: 0; list-style: none; }
  .legend li { display: flex; gap: 8px; align-items: baseline; }
  .legend button { padding: 1px 8px; font-size: 13px; }
  .swatch { display: inline-block; width: 12px; height: 12px; border-radius: 3px; flex: none; transform: translateY(1px); }
  .stage { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; margin-top: 8px; }
  .stage > * { min-width: 0; }
  @media (max-width: 760px) {
    .stage { grid-template-columns: 1fr; }
    .stage > div:last-child { order: -1; }   /* on a phone the picture goes above the code, so both fit while it plays */
    .code, textarea { min-height: 160px; max-height: 40vh; }
  }
  /* finger-sized controls on touch screens */
  @media (pointer: coarse) {
    button, select { min-height: 44px; }
    .legend button { min-height: 40px; padding: 4px 12px; }
    .files a { display: inline-block; min-height: 44px; line-height: 44px; padding: 0 8px; }
    input[type=checkbox] { width: 24px; height: 24px; vertical-align: middle; }
  }
  textarea, .code { width: 100%; border-radius: 8px; border: 1px solid var(--line); background: var(--panel); color: var(--ink);
    font: 13.5px/1.5 ui-monospace, Menlo, Consolas, monospace; padding: 8px 10px; tab-size: 2; }
  textarea { min-height: 260px; resize: vertical; }
  .code { white-space: pre; overflow: auto; min-height: 260px; margin: 0; max-width: 100%; }
  .code div { padding: 0 4px; border-radius: 3px; }
  .code .on { background: var(--hl); }
  canvas { width: 100%; height: 220px; display: block; border-radius: 8px; border: 1px solid var(--line); background: var(--panel); }
  #stack { display: flex; flex-direction: column-reverse; gap: 3px; margin: 4px 2px; }
  #stack div { font: 13px ui-monospace, Menlo, Consolas, monospace; border-left: 6px solid var(--voice); background: var(--panel); border-radius: 4px; padding: 2px 8px; transition: margin-left 0.2s; }
  #caption { font: 15px/1.4 ui-monospace, Menlo, Consolas, monospace; min-height: 1.5em; margin: 6px 2px; }
  #status { color: var(--muted); font-size: 14px; min-height: 1.5em; }
  .out { font: 13px ui-monospace, Menlo, Consolas, monospace; color: var(--muted); white-space: pre-wrap; }
  .quiz { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
  .choice { text-align: left; white-space: pre; font: 12px/1.4 ui-monospace, Menlo, Consolas, monospace; padding: 8px; overflow: hidden; max-height: 210px; }
  .choice.right { outline: 3px solid #16a34a; }
  .choice.wrong { outline: 3px solid var(--err); }
  .guide p, .guide li { max-width: 50em; }
</style>
</head>
<body>
<div class="wrap">
<h1>The Ear</h1>
<p class="lede">A program repeats things and hands work to itself; here you can hear both. Each time a loop goes round
you hear a click, so a loop becomes a rhythm. Each time a function calls another (or itself) a held note goes up a step,
and comes back down when it returns, so a function that calls itself sounds like a staircase climbing and coming back
down. The picture under the music shows the same thing. The programs are written in Pebble, a small programming
language made earlier tonight, and run right here in the page.</p>
<p class="row"><button class="primary" id="playTop">&#9654; Play a program</button> <span style="color: var(--muted)">or try one sound at a time:</span></p>

<ul class="legend">
  <li><span class="swatch" style="background: var(--voice)"></span><span><b>The voice</b>: a held note, one whole tone higher for every call still waiting (smaller steps beyond 12 calls, and it holds from 36). <button data-demo="stairs">hear 3 calls and returns</button></span></li>
  <li><span class="swatch" style="background: var(--loop0)"></span><span><b>A click</b>: one loop iteration. The outer loop is low and loud. <button data-demo="loop">hear a loop of 4</button></span></li>
  <li><span class="swatch" style="background: var(--loop1)"></span><span><b>Higher, softer clicks</b>: a loop inside a loop. <button data-demo="nested">hear 2 &times; 3</button></span></li>
  <li><span class="swatch" style="background: var(--muted)"></span><span><b>Two notes up / down</b>: a loop starts / ends. <button data-demo="door">hear a loop open and close</button></span></li>
  <li><span class="swatch" style="background: var(--loop0); opacity: 0.35"></span><span><b>A soft brush</b>: many iterations of a long loop, skipped (the first 12 and last 4 are kept). <button data-demo="long">hear a loop of 100</button></span></li>
  <li><span class="swatch" style="background: var(--bell)"></span><span><b>A bell</b>: the program printed something. <button data-demo="bell">hear a print</button></span></li>
  <li><span class="swatch" style="background: var(--err)"></span><span><b>A low thud</b>: an error; the run stops. <button data-demo="error">hear an error</button></span></li>
</ul>
<p class="out" id="demoSay" aria-live="polite"></p>

<h2>Listen</h2>
<div class="row">
  <label>program <select id="pick">${list.map((s) => `<option value="${s.name}">${s.name}</option>`).join('')}<option value="">(your own)</option></select></label>
  <button class="primary" id="play" title="P plays, Escape stops">&#9654; Play</button>
  <label>speed <select id="tempo"><option value="0.5">slow</option><option value="1" selected>normal</option><option value="1.8">fast</option></select></label>
  <label title="the soft held note that follows the call depth"><input type="checkbox" id="voice" checked> held note</label>
  <button id="edit">Edit the program</button>
  <span id="status" aria-live="polite"></span>
</div>
<div class="stage">
  <div><textarea id="src" spellcheck="false" aria-label="Pebble program" hidden></textarea>
    <div class="out" id="syntax" hidden>Pebble in one line: <code>let x = 1;</code> <code>x = x + 1;</code> <code>fn f(a) { return a; }</code> <code>for v in [1, 2] { }</code> <code>while x &lt; 9 { }</code> <code>if c { } else { }</code> <code>print(x);</code> (statements end with a semicolon)</div><div class="code" id="view" aria-label="the program, with the line being run highlighted"></div></div>
  <div><canvas id="picture" width="900" height="440" role="img" aria-label="a picture of the run: the call-depth staircase above, loop clicks below"></canvas>
    <div id="caption" aria-live="polite"></div>
    <div id="stack" aria-label="the calls waiting, newest on top"></div>
    <div class="out" id="out"></div>
    <details><summary class="out">the run as text</summary><p class="out" id="astext"></p><p class="out">&#8599; call &middot; &#8600; return &middot; [ loop starts &middot; &#8226; iteration (&#8728; inner loop) &middot; ] loop ends &middot; &hellip; iterations skipped &middot; &#9834; print &middot; &#10006; error</p></details></div>
</div>

<h2>Compare two</h2>
<p class="lede">Play one program, then another, with both pictures on screen. Try 3-recursion against 7-tail-call (the same
idea, but one climbs and the other does not), or 2-nested-loops against 9-bubble-sort.</p>
<div class="row">
  <label>A <select id="cmp-a">${list.map((s) => `<option${s.name === '3-recursion' ? ' selected' : ''}>${s.name}</option>`).join('')}</select></label>
  <label>B <select id="cmp-b">${list.map((s) => `<option${s.name === '7-tail-call' ? ' selected' : ''}>${s.name}</option>`).join('')}</select></label>
  <button class="primary" id="cmp-play">&#9654; Play A, then B</button>
</div>
<div class="stage"><canvas id="cmp-pa" width="900" height="440" role="img" aria-label="picture of A"></canvas><canvas id="cmp-pb" width="900" height="440" role="img" aria-label="picture of B"></canvas></div>

<h2>Quiz: which program made this sound?</h2>
<p class="lede">The page plays the run of one of four programs (chosen fairly at random from the samples that last 12 seconds or less, so that length gives nothing away), without showing which. Listen, then pick the program you
think it was. This is the real test of the Ear: if the sounds carry loops and recursion, you should beat chance (one in four).</p>
<div class="row"><button class="primary" id="quiz-play">&#9654; Play a mystery run</button><button id="quiz-again">Hear it again</button><span id="quiz-score" class="out"></span></div>
<div class="quiz" id="quiz"></div>
<details><summary class="out">what has been confused with what (in this browser)</summary><pre class="out" id="confusions"></pre></details>

<section class="guide">
<h2>What to listen for</h2>
<p>The author of this page could not hear it, so here is what each run <em>should</em> sound like. If what you hear
does not match, the sound is not doing its job; that is worth knowing too.</p>
<ul>
  <li><b>1-one-loop</b>: a door opening (two notes up), then eight even clicks, then the door closing, then a bell.
    You should be able to count the eight clicks.</li>
  <li><b>2-nested-loops</b>: a low click followed by a quick little door and four higher, softer clicks, three times over:
    &ldquo;<i>BUM</i> ti-ti-ti-ti, <i>BUM</i> ti-ti-ti-ti, <i>BUM</i> ti-ti-ti-ti&rdquo;. The low clicks are the rows, the high ones
    the columns. A bell after each row.</li>
  <li><b>3-recursion</b>: no clicks at all. The held note climbs six whole-tone steps, then walks back down the same six,
    then a bell. It should feel like going up a staircase and coming back.</li>
  <li><b>4-tree-recursion</b>: the note climbs, drops one or two steps, climbs again, many times: a jagged mountain range
    rather than one staircase. It never goes higher than five steps.</li>
  <li><b>5-loop-of-recursion</b>: four loop clicks, and after each one a staircase that is one step taller than the last
    (2, 3, 4, then 5 steps up and down; even depth(1) calls depth(0)), each ending in a bell.</li>
  <li><b>6-search-and-break</b>: six clicks, a bell, and the loop closes: it stopped early, long before the thirty
    iterations the range promised.</li>
  <li><b>7-tail-call</b>: one step up and one step down, however deep the count goes, because each call reuses the frame.
    Compare it with 3-recursion: same idea, flat sound.</li>
  <li><b>8-error</b>: clicks and bells, then a low thud and silence.</li>
  <li><b>10-lisp</b>, a bigger program (a Lisp interpreter in Pebble): a burst of clicks with a brush (the tokenizer), then a restless voice wandering up to eight steps (the evaluator calling itself), with bells for results. Only the start of the run is played.</li>
  <li><b>9-bubble-sort</b>: four groups of a low click and high clicks, each group one shorter than the last (4, 3, 2, 1):
    the shrinking triangle of work bubble sort does.</li>
</ul>
<p>The same notes are in WAV files, and each has a spectrogram, a picture of the sound with time left to right and pitch
bottom to top (the staircase is visible there as steps):</p>
<ul class="files">${list.map((x) => `<li><code>${x.name}</code>: <a href="sounds/${x.name}.wav">sound</a>, <a href="pictures/${x.name}.png">spectrogram</a>, <a href="samples/${x.name}.peb">program</a></li>`).join('')}</ul>
<p>The full listening guide, with a ten-minute check to try on a friend, is <a href="LISTENING.md">LISTENING.md</a>.</p>
</section>
</div>
<script>
${safeCode(bundle())}
const SAMPLES = ${safeJson(list)};
const $ = (id) => document.getElementById(id);
let audio = null;
let playing = null;
function ctx() {
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) return null;
  audio = audio || new AC();
  if (audio.resume) audio.resume();
  return audio;
}
function stop() {
  if (playing) { try { playing.source.stop(); } catch { /* already stopped */ } playing = null; }
}
// Plays a rendered piece (the same samples the WAV files hold); onFrame(t) is called while it plays.
function play(piece, onFrame) {
  stop();
  const ac = ctx();
  if (!ac) { $('status').textContent = 'This browser cannot play sound; the picture still shows the run.'; return false; }
  const samples = Ear.render(piece, { voice: !$('voice') || $('voice').checked !== false });
  const buffer = ac.createBuffer(1, samples.length, Ear.RATE);
  buffer.getChannelData(0).set(samples);
  const source = ac.createBufferSource();
  source.buffer = buffer;
  source.connect(ac.destination);
  const t0 = ac.currentTime + 0.05;
  source.start(t0);
  const me = { source };
  playing = me;
  const tick = () => {
    if (playing !== me) return;
    const t = ac.currentTime - t0;
    if (onFrame) onFrame(t);
    if (t < piece.duration) requestAnimationFrame(tick); else playing = null;
  };
  requestAnimationFrame(tick);
  return true;
}

// ----- the picture: depth staircase above, loop clicks below, playhead -----
function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888'; }
function draw(piece, t, canvasId) {
  const cv = $(canvasId || 'picture');
  const g = cv.getContext && cv.getContext('2d');
  if (!g) return;
  const W = cv.width;
  const H = cv.height;
  g.clearRect(0, 0, W, H);
  const dur = piece.duration;
  const x = (time) => 30 + (time / dur) * (W - 40);
  const maxDepth = Math.max(1, ...piece.voice.map((v) => v.depth));
  const top = 20;
  const stairsH = H * 0.55;
  const y = (d) => top + stairsH - (d / maxDepth) * stairsH;
  // grid lines for depths
  g.strokeStyle = css('--line'); g.lineWidth = 1;
  for (let d = 0; d <= maxDepth; d++) { g.beginPath(); g.moveTo(30, y(d)); g.lineTo(W - 10, y(d)); g.stroke(); }
  g.fillStyle = css('--muted'); g.font = '24px system-ui, sans-serif';
  g.fillText('call depth', 34, 20);
  // the staircase
  g.strokeStyle = css('--voice'); g.lineWidth = 5; g.beginPath();
  piece.voice.forEach((v, i) => {
    const next = i + 1 < piece.voice.length ? piece.voice[i + 1].t : dur - 0.4;
    if (i === 0) g.moveTo(x(v.t), y(v.depth)); else g.lineTo(x(v.t), y(v.depth));
    g.lineTo(x(next), y(v.depth));
  });
  g.stroke();
  // clicks, one row per nesting level; prints; errors
  const base = top + stairsH + 30;
  const colours = [css('--loop0'), css('--loop1'), css('--loop2')];
  for (const n of piece.notes) {
    if (n.kind === 'iter') { g.fillStyle = colours[Math.min(n.level, 2)]; g.fillRect(x(n.t) - 2, base + n.level * 26, 4, 22 - n.level * 4); }
    if (n.kind === 'loopStart' || n.kind === 'loopEnd') { g.fillStyle = css('--muted'); g.beginPath(); g.arc(x(n.t), base + n.level * 26 + 10, 5, 0, 7); g.fill(); }
    if (n.kind === 'print') { g.fillStyle = css('--bell'); g.beginPath(); g.arc(x(n.t), top + 6, 7, 0, 7); g.fill(); }
    if (n.kind === 'skip') { g.fillStyle = colours[Math.min(n.level, 2)]; g.globalAlpha = 0.35; g.fillRect(x(n.t), base + n.level * 26 + 6, x(n.t + 3 * piece.beat) - x(n.t), 10); g.globalAlpha = 1; }
    if (n.kind === 'error') { g.fillStyle = css('--err'); g.fillRect(x(n.t) - 4, top, 8, H - top - 10); }
  }
  if (t !== undefined) { g.strokeStyle = css('--ink'); g.lineWidth = 2; g.beginPath(); g.moveTo(x(t), 4); g.lineTo(x(t), H - 4); g.stroke(); }
}

// ----- the source view, with the running line lit -----
function showCode(src, line) {
  const view = $('view');
  view.textContent = '';
  src.replace(/\\n$/, '').split('\\n').forEach((text, i) => {
    const d = document.createElement('div');
    d.textContent = String(i + 1).padStart(2) + '  ' + text;
    if (i + 1 === line) d.className = 'on';
    view.appendChild(d);
  });
}

// A caption for what is sounding now, so the mapping can be learned (and read by a screen reader).
function describe(n) {
  const loop = ['outer loop', 'inner loop', 'innermost loop'][Math.min(n.level || 0, 2)];
  switch (n.kind) {
    case 'call': return '\u2197 call ' + String(n.fn).replace(/@.*/, '') + '(): ' + n.depth + ' call' + (n.depth === 1 ? '' : 's') + ' waiting';
    case 'return': return '\u2198 return: ' + n.depth + ' call' + (n.depth === 1 ? '' : 's') + ' still waiting';
    case 'loopStart': return '\u25b8 ' + loop + ' starts (line ' + n.line + ')';
    case 'iter': return '\u2022 ' + loop + ', iteration ' + n.n + ' (line ' + n.line + ')';
    case 'loopEnd': return '\u25c2 ' + loop + ' ends after ' + n.n + ' iteration' + (n.n === 1 ? '' : 's');
    case 'print': return '\u266a print: ' + n.text;
    case 'error': return '\u2716 error: ' + n.text;
    case 'skip': return '\u2026 ' + n.count + ' more iteration' + (n.count === 1 ? '' : 's') + ' of the ' + loop + ', skipped';
    default: return '';
  }
}
// The calls waiting for an answer, as a pile of frames (newest on top), each with the values
// it was called with. It grows and shrinks with the voice.
let shownStack = '';
function showStack(piece, k, started) {
  const frames = [];
  if (started) for (let i = 0; i <= k; i++) {
    const n = piece.notes[i];
    if (n.kind === 'call') { frames.length = n.depth - 1; frames.push(String(n.fn).replace(/@.*/, '') + '(' + (n.args || '') + ')'); }
    if (n.kind === 'return') frames.length = n.depth;
  }
  const key = frames.join('|');
  if (key === shownStack) return;
  shownStack = key;
  const box = $('stack');
  box.textContent = '';
  frames.forEach((f, i) => { const d = document.createElement('div'); d.textContent = f; d.style.marginLeft = (i * 10) + 'px'; box.appendChild(d); });
}
let current = null;
function prepare() {
  // '(your own)' in the list means the editor's program, whether or not the editor is showing
  const own = $('pick').value === '';
  const src = own ? $('src').value : (SAMPLES.find((s) => s.name === $('pick').value) || SAMPLES[0]).src;
  const piece = Ear.listen(Ear.P, src, { tempo: Number($('tempo').value) || 1 });
  current = { src, piece };
  showCode(src, 0);
  draw(piece);
  const c = (k) => piece.events.filter((e) => e.kind === k).length;
  const atLeast = piece.stoppedEarly ? 'at least ' : '';
  const some = (k) => (c(k) ? atLeast : '') + c(k); // 'at least' only where there is something to count
  $('status').textContent = piece.duration.toFixed(1) + ' s: ' + some('call') + ' calls, ' + some('iter') + ' loop iterations, ' + c('print') + ' prints' +
    (piece.stoppedEarly ? ' (the run had not finished when the Ear stopped listening: perhaps an endless loop)' : piece.truncated ? ' (only the start of a long run)' : '') +
    (piece.error ? '; it ends in an error' : '');
  $('astext').textContent = Ear.text(piece.notes);
  $('out').textContent = piece.lines.join('\\n') + (piece.error ? '\\n' + piece.error : '');
  return current;
}
$('tempo').onchange = () => prepare();
$('pick').onchange = () => { if (!$('pick').value && !$('src').value) $('src').value = current ? current.src : SAMPLES[0].src; if ($('pick').value) { $('src').hidden = true; $('view').hidden = false; $('syntax').hidden = true; } prepare(); };
$('edit').onclick = () => {
  $('src').value = current ? current.src : SAMPLES[0].src;
  $('src').hidden = false; $('view').hidden = true; $('pick').value = ''; $('syntax').hidden = false;
};
$('src').addEventListener('input', () => { try { prepare(); } catch { /* half-typed */ } });
$('play').onclick = () => {
  const { src, piece } = prepare();
  if ($('src').hidden === false) { $('src').hidden = true; $('view').hidden = false; }
  let k = 0;
  play(piece, (t) => {
    while (k + 1 < piece.notes.length && piece.notes[k + 1].t <= t) k++;
    const n = piece.notes[k];
    showCode(src, n && n.t <= t ? n.line : 0);
    if (n && n.t <= t) $('caption').textContent = describe(n);
    showStack(piece, k, n && n.t <= t);
    // the output so far: one line per bell already heard
    const heardPrints = piece.notes.slice(0, n && n.t <= t ? k + 1 : 0).filter((x) => x.kind === 'print').length;
    const errorHeard = piece.notes.slice(0, k + 1).some((x) => x.kind === 'error' && x.t <= t);
    $('out').textContent = piece.lines.slice(0, heardPrints).join('\\n') + (errorHeard ? '\\n' + piece.error : '');
    draw(piece, t);
  });
};

// Keyboard: P plays (unless you are typing in the editor), Escape stops.
document.addEventListener('keydown', (e) => {
  if (e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'p' || e.key === 'P') { e.preventDefault(); $('play').onclick(); }
  if (e.key === 'Escape') stop();
});

// ----- the legend's demos: tiny programs, each showing one sound -----
const DEMOS = {
  stairs: 'fn f(n) { if n == 0 { return 0; } return 1 + f(n - 1); }\\nf(3);',
  loop: 'for i in range(0, 4) { }',
  nested: 'for i in range(0, 2) {\\n  for j in range(0, 3) { }\\n}',
  door: 'for i in range(0, 1) { }',
  bell: 'print("ding");',
  error: 'print(1 / 0);',
  long: 'for i in range(0, 100) { }',
};
for (const b of document.querySelectorAll('[data-demo]')) {
  b.onclick = () => {
    const piece = Ear.listen(Ear.P, DEMOS[b.dataset.demo]);
    draw(piece);
    const ok = play(piece, (t) => draw(piece, t));
    // say what is playing next to the button, so a silent phone does not look broken
    $('demoSay').textContent = (ok === false ? 'No sound here, but ' : 'Playing: ' + b.textContent.replace(/^hear /, '') + '. ') + (ok === false ? 'the picture under Listen shows it.' : 'The picture under Listen shows it; if you hear nothing, check that the sound is on.');
  };
}
$('playTop').onclick = () => { $('play').scrollIntoView({ block: 'center' }); $('play').onclick(); };

// ----- compare: A, a short pause, then B -----
$('cmp-play').onclick = () => {
  const get = (id) => Ear.listen(Ear.P, SAMPLES.find((s) => s.name === $(id).value).src, { tempo: Number($('tempo').value) || 1 });
  const a = get('cmp-a');
  const b = get('cmp-b');
  draw(a, undefined, 'cmp-pa');
  draw(b, undefined, 'cmp-pb');
  play(a, (t) => {
    draw(a, t, 'cmp-pa');
    if (t >= a.duration) setTimeout(() => play(b, (u) => draw(b, u, 'cmp-pb')), 400);
  });
};

// ----- the quiz -----
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* not kept */ } } };
let tally = (() => { try { return JSON.parse(store.get('ear-quiz') || '{"right":0,"asked":0}'); } catch { return { right: 0, asked: 0 }; } })();
let mystery = null;
function showConfusions() {
  const pairs = Object.entries(tally.pairs || {}).sort((a, b) => b[1] - a[1]);
  const wrong = pairs.filter(([k]) => { const [a, b] = k.split(' -> '); return a !== b; });
  $('confusions').textContent = pairs.length
    ? 'played -> picked: times\\n' + pairs.map(([k, n]) => k + ': ' + n).join('\\n') + (wrong.length ? '' : '\\n(no confusions yet)')
    : 'Nothing yet. Each answer adds a line here.';
}
function showTally() {
  showConfusions(); $('quiz-score').textContent = tally.asked ? tally.right + ' right out of ' + tally.asked + ' (chance would be about ' + (tally.asked / 4).toFixed(1) + ')' : ''; }
$('quiz-play').onclick = () => {
  // a fair shuffle (Fisher-Yates); sort() with a random comparator favours some orders
  const pool = SAMPLES.filter((s) => s.quiz);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  pool.length = 4;
  const answer = Math.floor(Math.random() * 4);
  mystery = { pool, answer, done: false, piece: Ear.listen(Ear.P, pool[answer].src) };
  const box = $('quiz');
  box.textContent = '';
  pool.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'choice';
    b.textContent = s.src.split('\\n').filter((l) => !l.startsWith('#')).join('\\n');
    b.onclick = () => {
      if (mystery.done) return;
      mystery.done = true;
      tally.asked++;
      if (i === answer) tally.right++;
      // keep a confusion count per pair, to see which structures the sound fails to tell apart
      tally.pairs = tally.pairs || {};
      const key = pool[answer].name + ' -> ' + s.name;
      tally.pairs[key] = (tally.pairs[key] || 0) + 1;
      store.set('ear-quiz', JSON.stringify(tally));
      b.classList.add(i === answer ? 'right' : 'wrong');
      box.children[answer].classList.add('right');
      showTally();
    };
    box.appendChild(b);
  });
  play(mystery.piece);
};
$('quiz-again').onclick = () => { if (mystery) play(mystery.piece); };
showTally();
prepare();
</script>
</body>
</html>
`;
}

if (require.main === module) {
  const html = page();
  const file = path.join(__dirname, 'index.html');
  if (process.argv.includes('--check')) {
    // compare only: say whether index.html is up to date, and change nothing
    const same = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === html;
    console.log(same ? 'index.html is up to date' : 'index.html differs from what build.js would write (run node build.js)');
    process.exit(same ? 0 : 1);
  }
  fs.writeFileSync(file, html);
  console.log(`wrote index.html (${(html.length / 1024).toFixed(0)} KB)`);
}
module.exports = { page, bundle, samples };
