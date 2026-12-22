'use strict';
// Builds debugger.html: a time-travel debugger for Pebble's bytecode VM. The program runs once,
// recording every instruction (up to a limit); then a slider moves back and forth through the
// run, showing the source line, the bytecode, the stack, the function's local variables and
// the output printed so far.
//   node build-debugger.js
const fs = require('node:fs');
const path = require('node:path');
const { bundle } = require('./build-playground.js');

const SAMPLE = `# Step through this with the slider, or press Step.
fn fact(n) {
  if n <= 1 { return 1; }
  return n * fact(n - 1);
}
let xs = [];
for i in range(1, 5) {
  push(xs, fact(i));
}
print("factorials:", xs);
try { print(xs[9]); } catch e { print("caught:", e.message); }
`;

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pebble Time Machine</title>
<style>
  :root { --bg: #f7f5f0; --panel: #ffffff; --ink: #1d1b18; --muted: #6b665d; --line: #ddd8cc; --accent: #3d6b5a; --hl: #f3e3a6; --err: #a33a2a; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171614; --panel: #201f1c; --ink: #ece8df; --muted: #9a958a; --line: #36342f; --accent: #7fb8a0; --hl: #4a4224; --err: #ef8a78; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }
  header { padding: 16px 16px 4px; }
  h1 { margin: 0; font-size: 20px; }
  header p { margin: 2px 0 0; color: var(--muted); }
  .bar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding: 10px 16px; }
  button { font: inherit; font-size: 14px; padding: 5px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); }
  button.primary { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  input[type=range] { flex: 1 1 240px; accent-color: var(--accent); }
  #where { color: var(--muted); font: 13px ui-monospace, Menlo, Consolas, monospace; }
  main { display: grid; grid-template-columns: 1.1fr 1fr 0.9fr; gap: 12px; padding: 0 16px 16px; }
  @media (max-width: 900px) { main { grid-template-columns: 1fr; } }
  .panel { background: var(--panel); border: 1px solid var(--line); border-radius: 8px; min-width: 0; }
  .panel h2 { font-size: 13px; margin: 0; padding: 6px 10px; border-bottom: 1px solid var(--line); color: var(--muted); font-weight: 600; }
  textarea, .code { width: 100%; margin: 0; border: 0; background: transparent; color: var(--ink); font: 13px/1.5 ui-monospace, Menlo, Consolas, monospace; padding: 8px 10px; }
  textarea { min-height: 260px; resize: vertical; outline: none; tab-size: 2; }
  .code { white-space: pre; overflow: auto; max-height: 420px; }
  .code div { padding: 0 4px; border-radius: 3px; }
  .code .on { background: var(--hl); }
  #srcview div { cursor: pointer; }
  #srcview div:hover { outline: 1px solid var(--line); }
  .muted { color: var(--muted); }
  .err { color: var(--err); }
  table { border-collapse: collapse; width: 100%; font: 13px ui-monospace, Menlo, Consolas, monospace; }
  td { padding: 2px 10px; border-bottom: 1px solid var(--line); vertical-align: top; word-break: break-all; }
  td:first-child { color: var(--muted); width: 1%; white-space: nowrap; }
</style>
</head>
<body>
<header><h1>Pebble Time Machine</h1><p>Run a program once on the bytecode VM, then move through every instruction it executed, forwards and back (the arrow keys work too), or press Listen to hear the run as music while the slider follows.</p></header>
<div class="bar">
  <button class="primary" id="record">Record run</button>
  <button id="edit">Edit</button>
  <button id="growit">Grow it</button>
  <button id="back">&larr; Step</button>
  <button id="fwd">Step &rarr;</button>
  <button id="nextline">Next line</button>
  <button id="listen" title="play the run as music, with the slider following">&#9835; Listen</button>
  <input type="range" id="slider" min="0" max="0" value="0" aria-label="instruction">
  <span id="where"></span>
</div>
<main>
  <section class="panel"><h2>Source (click a line to jump to the next time it runs)</h2><textarea id="src" spellcheck="false" aria-label="Pebble source"></textarea><div class="code" id="srcview" hidden></div></section>
  <section class="panel"><h2 id="fnname">Bytecode</h2><div class="code" id="bytecode"></div></section>
  <section class="panel">
    <h2>Stack (top last)</h2><table id="stack"></table>
    <h2>Local variables</h2><table id="locals"></table>
    <h2>Output so far</h2><div class="code" id="out"></div>
  </section>
</main>
<script>
${bundle().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
${fs.readFileSync(path.join(__dirname, 'music.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const LIMIT = 50000;
const $ = (id) => document.getElementById(id);
let steps = [];
let listing = {};
let srcLines = [];
let final = null;

function record() {
  const src = $('src').value;
  steps = [];
  const printed = [];
  final = null;
  try {
    listing = {};
    // disassemble once, to show each function's code with the current instruction highlighted
    for (const block of Pebble.bytecode(src).split(/(?=^== )/m)) {
      const name = /^== (\\S+?)\\(/.exec(block)[1];
      listing[name] = block.split('\\n').slice(1).filter(Boolean);
    }
    Pebble.run.vm(src, (s) => printed.push(s), {
      maxSteps: 1e6,
      onStep: (st) => {
        if (steps.length >= LIMIT) throw new Pebble.PebbleError('the time machine records the first ' + LIMIT + ' instructions only', 0, true);
        st.printed = printed.length;
        steps.push(st);
      },
    });
    final = { ok: true };
  } catch (e) {
    final = { ok: false, msg: e instanceof Pebble.PebbleError ? Pebble.describeError(e, src) : 'internal error: ' + e.message };
  }
  record.printed = printed;
  srcLines = src.split('\\n');
  $('slider').max = Math.max(0, steps.length - 1);
  $('slider').value = 0;
  $('src').hidden = true;
  $('srcview').hidden = false;
  show(0);
}

function rows(table, pairs) {
  table.textContent = '';
  for (const [a, b] of pairs) {
    const tr = table.insertRow();
    tr.insertCell().textContent = a;
    tr.insertCell().textContent = b;
  }
  if (!pairs.length) table.insertRow().insertCell().textContent = '(empty)';
}

function show(i) {
  const st = steps[i];
  const out = record.printed || [];
  if (!st) {
    // nothing ran (a syntax error, or an empty program): clear every panel and go back to editing
    $('out').textContent = final && !final.ok ? final.msg : 'Nothing recorded: the program ran no instructions.';
    for (const id of ['srcview', 'bytecode', 'stack', 'locals']) $(id).textContent = '';
    $('where').textContent = 'nothing recorded';
    $('fnname').textContent = 'Bytecode';
    $('src').hidden = false;
    $('srcview').hidden = true;
    return;
  }
  $('where').textContent = 'instruction ' + (i + 1) + ' of ' + steps.length + ', line ' + st.line + ', depth ' + st.depth;
  $('fnname').textContent = 'Bytecode of ' + st.fn;
  const view = $('srcview');
  view.textContent = '';
  srcLines.forEach((text, k) => {
    const d = document.createElement('div');
    d.textContent = String(k + 1).padStart(3) + '  ' + text;
    if (k + 1 === st.line) d.className = 'on';
    d.onclick = () => jumpToLine(k + 1);
    view.appendChild(d);
  });
  const bc = $('bytecode');
  bc.textContent = '';
  for (const text of listing[st.fn] || []) {
    const d = document.createElement('div');
    d.textContent = text;
    if (Number(text.trim().split(/\\s+/)[0]) === st.pc) d.className = 'on';
    bc.appendChild(d);
  }
  rows($('stack'), st.stack.map((v, k) => [String(k), v]));
  rows($('locals'), st.locals);
  let text = out.slice(0, st.printed).join('\\n');
  if (i === steps.length - 1 && final) {
    text = out.join('\\n');
    if (!final.ok) text += (text ? '\\n' : '') + final.msg;
    else text += (text ? '\\n' : '') + '(program finished)';
  }
  $('out').textContent = text;
  for (const el of [...view.children, ...bc.children]) if (el.className === 'on' && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
}

const go = (i) => { if (!steps.length) return; const n = Math.max(0, Math.min(steps.length - 1, i)); $('slider').value = n; show(n); };
$('record').onclick = () => { stopMusic(); record(); };

// The music box (music.js): each source line the run visits is a note, deeper calls play
// higher, prints ring a chord; the slider follows the music.
let audio = null;
let playing = null;
function stopMusic() {
  if (!playing) return;
  try { playing.master.disconnect(); } catch { /* already gone */ }
  playing = null;
  $('listen').textContent = '\u266b Listen';
}
$('listen').onclick = () => {
  if (playing) { stopMusic(); return; }
  if (!steps.length) return;
  const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!AC) { $('where').textContent = 'this browser cannot play sound'; return; }
  audio = audio || new AC();
  if (audio.resume) audio.resume();
  const notes = compose(steps);
  const t0 = audio.currentTime + 0.15;
  const master = audio.createGain();
  master.gain.value = 0.12;
  master.connect(audio.destination);
  for (const n of notes) {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = 'triangle';
    o.frequency.value = n.f;
    g.gain.setValueAtTime(0, t0 + n.t);
    g.gain.linearRampToValueAtTime(n.v, t0 + n.t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + n.t + n.dur * 3);
    o.connect(g);
    g.connect(master);
    o.start(t0 + n.t);
    o.stop(t0 + n.t + n.dur * 3 + 0.05);
  }
  playing = { master, t0, notes };
  $('listen').textContent = '\u25a0 Stop';
  const end = notes.reduce((m, n) => Math.max(m, n.t + n.dur * 3), 0);
  let k = 0;
  const follow = () => {
    if (!playing || playing.notes !== notes) return;
    const t = audio.currentTime - t0;
    while (k < notes.length - 1 && notes[k + 1].t <= t) k++;
    if (t >= 0) go(notes[k].step);
    if (t > end) { go(steps.length - 1); stopMusic(); return; }
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
};
$('slider').oninput = () => show(Number($('slider').value));
$('back').onclick = () => go(Number($('slider').value) - 1);
$('fwd').onclick = () => go(Number($('slider').value) + 1);
$('nextline').onclick = () => {
  let i = Number($('slider').value);
  const line = steps[i] && steps[i].line;
  while (i < steps.length - 1 && steps[i].line === line) i++;
  go(i);
};
// Arrow keys step back and forth (unless you are typing in the editor).
document.addEventListener('keydown', (e) => {
  if ((e.target && e.target.tagName === 'TEXTAREA') || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); go(Number($('slider').value) + 1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); go(Number($('slider').value) - 1); }
});
$('growit').onclick = () => { location.href = 'garden.html#code=' + encodeURIComponent($('src').value); };
$('edit').onclick = () => { $('src').hidden = false; $('srcview').hidden = true; };
// The next recorded instruction on that line after the current one (wrapping around), so a
// click works like a breakpoint you can hit again and again.
function jumpToLine(line) {
  const from = Number($('slider').value);
  for (let k = 1; k <= steps.length; k++) {
    const i = (from + k) % steps.length;
    if (steps[i].line === line && (k === 1 || steps[(i - 1 + steps.length) % steps.length].line !== line)) { go(i); return; }
  }
  $('where').textContent = 'line ' + line + ' never ran';
}
// a damaged link (cut off mid-escape) falls back to the sample instead of stopping the page
const shared = /^#code=/.test(location.hash) ? (() => { try { return decodeURIComponent(location.hash.slice(6)); } catch { return null; } })() : null;
$('src').value = shared ?? ${JSON.stringify(SAMPLE).replace(/</g, '\\u003c')};
record();
</script>
</body>
</html>
`;

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'debugger.html'), PAGE);
  console.log(`wrote debugger.html (${(PAGE.length / 1024).toFixed(0)} KB)`);
}
module.exports = { page: () => PAGE, SAMPLE };
