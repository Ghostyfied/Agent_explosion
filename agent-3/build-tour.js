'use strict';
// Builds index.html: a tour of Pebble in one self-contained page. Every example is editable
// and runs in the page, on whichever of the three engines the reader picks.
//   node build-tour.js
const fs = require('node:fs');
const path = require('node:path');
const { bundle } = require('./build-playground.js');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// [id, title, prose (HTML), code]
const TOUR = [
  ['hello', 'Hello', `<p>Pebble is a small language with three engines that must agree on every program:
a tree-walking interpreter, a bytecode virtual machine and a compiler to JavaScript.
Statements end with <code>;</code>, comments start with <code>#</code>. Edit any example and press Run
(or Ctrl+Enter). In an editor, Tab indents; Escape and then Tab moves on.</p>`,
  `# let declares a variable, = changes it
let name = "Pebble";
let year = 2026;
year = year + 1;
print("hello from", name, "in", year);
print(\`templates take any expression: {name} has {len(name)} letters\`);`],

  ['values', 'Values', `<p>Numbers, strings, <code>true</code>, <code>false</code>, <code>nil</code>, lists, maps and
functions. Only <code>nil</code> and <code>false</code> are falsy. <code>+</code> joins strings (and lists);
lists compare by value.</p>`,
  `let xs = [3, 1, 2];
let m = {lang: "Pebble", "two words": 2};
m.year = 2026;
print(type(1), type("s"), type(xs), type(m), type(nil), type(print));
print(xs[0], m.lang, m["two words"], m.nope);
print("n = " + (41 + 1), "left to right: " + 1 + 2, [1, 2] + [3], [1, [2]] == [1, [2]]);
print(0 and "zero is truthy", nil or "nil is falsy");`],

  ['control', 'Control flow', `<p><code>if</code> / <code>else if</code> / <code>else</code>, <code>while</code>,
and <code>for x in</code> over lists, map keys and the characters of a string.
<code>break</code> and <code>continue</code> work in both loops.</p>`,
  `for n in range(1, 16) {
  if n % 15 == 0 { print("FizzBuzz"); }
  else if n % 3 == 0 { print("Fizz"); }
  else if n % 5 == 0 { print("Buzz"); }
  else { print(n); }
}
let word = "";
for c in "pebble" { if c == "e" { continue; } word = word + upper(c); }
print(word);`],

  ['functions', 'Functions and closures', `<p>Functions are values and close over the variables around them.
A function may call one declared later in the same block.</p>`,
  `fn make_counter() {
  let count = 0;
  return fn() { count = count + 1; return count; };
}
let a = make_counter();
let b = make_counter();
a(); a();
print("a:", a(), "b:", b());

let twice = fn(f, x) { return f(f(x)); };
print(twice(fn(x) { return x * 10; }, 3));
print(map([1, 2, 3], fn(x) { return x * x; }), filter(range(0, 10), fn(x) { return x % 3 == 0; }));
print(sort(["pear", "fig", "apple"], fn(a, b) { return len(a) < len(b); }));`],

  ['tail', 'Tail calls', `<p><code>return f(...)</code> reuses the current frame, so tail recursion runs in constant
stack on every engine. (Outside a tail position, recursion deeper than a few thousand calls is a
stack overflow.)</p>`,
  `fn count_down(n, steps) {
  if n == 0 { return steps; }
  return count_down(n - 1, steps + 1);
}
print(count_down(100000, 0));

fn is_even(n) { if n == 0 { return true; } return is_odd(n - 1); }
fn is_odd(n) { if n == 0 { return false; } return is_even(n - 1); }
print(is_even(30001));`],

  ['errors', 'Errors', `<p>Errors carry a line number. <code>try</code> / <code>catch</code> catches them as a map
<code>{message, line}</code>, and <code>error(msg)</code> raises your own. A stack overflow and the step
limit (which keeps an endless loop from freezing this page) cannot be caught.</p>`,
  `fn safe_div(a, b) {
  try { return a / b; }
  catch e { print("caught:", e.message, "on line", e.line); return nil; }
}
print(safe_div(10, 4), safe_div(1, 0));

try { error("my own error"); } catch e { print(e); }

let xs = [1, 2, 3];
print(xs[10]);   # not caught: this one stops the program`],

  ['text', 'Text and maps', `<p>Strings have the usual helpers (<code>split</code>, <code>join</code>,
<code>replace</code>, <code>upper</code>, <code>slice</code>...), and maps make good counters. The full list is in
<a href="#reference">Built-ins</a>.</p>`,
  `let text = "the quick brown fox jumps over the lazy dog the end";
let counts = {};
for w in split(text, " ") {
  if has(counts, w) { counts[w] = counts[w] + 1; } else { counts[w] = 1; }
}
let top = sort(keys(counts), fn(a, b) { return counts[a] > counts[b]; });
print("most common:", top[0], "x", counts[top[0]]);
print(join(map(split("pebble is small", " "), upper), "-"));
print(replace("a,b,c", ",", " and "), reverse("stressed"), index("pebble", "b"));
print(\`{len(keys(counts))} different words in {len(text)} characters\`);`],

  ['engines', 'Inside the three engines', `<p>The same program, three ways. <b>Show bytecode</b> prints what the
compiler makes for the stack VM (each variable already resolved to a slot); <b>Show JavaScript</b> prints
what the JS backend hands to the browser's own compiler. The time machine (<b>Step through it</b>) plays
the bytecode one instruction at a time.</p>`,
  `fn area(w, h) { return w * h; }
let total = 0;
for side in [1, 2, 3] {
  total = total + area(side, side);
}
print(total);`],

  ['lisp', 'A Lisp, written in Pebble', `<p>A bigger program: a tokenizer, reader and evaluator for a tiny Lisp,
in about 40 lines of Pebble. On the JavaScript engine that is Lisp running in Pebble running in
JavaScript.</p>`,
  fs.readFileSync(path.join(__dirname, 'examples', 'lisp.peb'), 'utf8').trim()],
];

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pebble Tour</title>
<style>
  :root { --bg: #f7f5f0; --panel: #ffffff; --ink: #1d1b18; --muted: #6b665d; --line: #ddd8cc; --accent: #3d6b5a; --err: #a33a2a; --code: #f0ede5; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171614; --panel: #201f1c; --ink: #ece8df; --muted: #9a958a; --line: #36342f; --accent: #7fb8a0; --err: #ef8a78; --code: #2a2925; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  .wrap { max-width: 860px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 30px; margin: 0 0 4px; }
  h2 { font-size: 20px; margin: 40px 0 8px; }
  section { scroll-margin-top: 8em; } /* the sticky bar wraps to several rows on a phone */
  .lede { color: var(--muted); margin: 0 0 16px; }
  nav { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 16px 0; }
  a { color: var(--accent); }
  code { background: var(--code); padding: 1px 5px; border-radius: 4px; font: 14px ui-monospace, Menlo, Consolas, monospace; }
  .bar { position: sticky; top: 0; background: var(--bg); padding: 8px 0; border-bottom: 1px solid var(--line); display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: center; z-index: 1; }
  select, button { font: inherit; font-size: 14px; padding: 5px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); }
  button.run { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  textarea, pre { display: block; width: 100%; margin: 8px 0 0; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); font: 13.5px/1.45 ui-monospace, Menlo, Consolas, monospace; tab-size: 2; overflow: auto; }
  textarea { resize: vertical; }
  pre { white-space: pre-wrap; min-height: 2.6em; }
  .err { color: var(--err); }
  .meta { color: var(--muted); }
  .row { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
  .teaser { display: block; margin: 12px 0 4px; text-decoration: none; }
  .teaser img { width: 100%; height: auto; border-radius: 8px; display: block; }
  .teaser span { display: block; margin-top: 4px; }
  footer { margin-top: 48px; color: var(--muted); font-size: 14px; }
  table { border-collapse: collapse; width: 100%; font-size: 15px; }
  td { padding: 4px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
  td:first-child { white-space: nowrap; }
  @media (max-width: 600px) { td:first-child { white-space: normal; } }
</style>
</head>
<body>
<div class="wrap">
<h1>Pebble</h1>
<p class="lede">A tiny language, three engines that agree, and a tour you can edit and run.</p>
<a href="garden.html" class="teaser"><img src="garden-lineage.png" alt="seven generations of a plant bred from a Pebble program, each larger and more in bloom" width="1283" height="773"><span>New: the Code Garden, where programs grow into plants &rarr;</span></a>
<div class="bar">
  <label>engine <select id="engine">
    <option value="tree">tree-walker</option><option value="vm">bytecode VM</option><option value="js">compiled to JS</option>
  </select></label>
  <a href="playground.html">open the playground</a>
  <a href="debugger.html">time machine (step through the VM)</a>
  <a href="koans.html">koans (exercises)</a>
  <a href="sandbox.html">Pebble next door</a>
  <a href="garden.html">the code garden</a>
  <a href="README.md">README</a>
</div>
<nav>${TOUR.map(([id, title]) => `<a href="#${id}">${esc(title)}</a>`).join('')}<a href="#reference">Built-ins</a></nav>
${TOUR.map(([id, title, prose, code]) => `<section id="${id}">
<h2>${esc(title)}</h2>
${prose}
<textarea rows="${Math.min(22, code.split('\n').length + 1)}" spellcheck="false" aria-label="${esc(title)} example">${esc(code)}</textarea>
<div class="row"><button class="run">Run</button><button class="race">Run on all three engines</button><button class="reset">Reset</button><button class="step">Step through it</button>${id === 'engines' ? '<button class="bytecode">Show bytecode</button><button class="tojs">Show JavaScript</button>' : ''}</div>
<pre aria-live="polite"></pre>
</section>`).join('\n')}
<section id="reference" class="ref">
<h2>Built-ins</h2>
<table>${Object.values(require('./pebble.js').BUILTIN_DOCS).map(([sig, what]) => `<tr><td><code>${esc(sig)}</code></td><td>${esc(what)}</td></tr>`).join('')}</table>
</section>
<footer>Pebble is plain JavaScript with no dependencies. Every engine runs right here in the page;
nothing is sent anywhere.</footer>
</div>
<script>
${bundle().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const NAMES = { tree: 'tree-walker', vm: 'bytecode VM', js: 'compiled to JS' };
const engine = document.getElementById('engine');
function runOnce(name, src) {
  const lines = [];
  const t = performance.now();
  try {
    Pebble.run[name](src, (s) => lines.push(s), { maxSteps: 20000000 });
    return { lines, error: null, ms: performance.now() - t };
  } catch (e) {
    const msg = e instanceof Pebble.PebbleError ? Pebble.describeError(e, src) : 'internal error: ' + e.message;
    return { lines, error: msg, ms: performance.now() - t };
  }
}
function render(pre, r, note) {
  pre.textContent = r.lines.join('\\n');
  if (r.error) { const s = document.createElement('span'); s.className = 'err'; s.textContent = (r.lines.length ? '\\n' : '') + r.error; pre.appendChild(s); }
  const m = document.createElement('span'); m.className = 'meta'; m.textContent = '\\n-- ' + note; pre.appendChild(m);
}
for (const section of document.querySelectorAll('section:not(.ref)')) {
  const ta = section.querySelector('textarea');
  const pre = section.querySelector('pre');
  const original = ta.value;
  const run = () => { const r = runOnce(engine.value, ta.value); render(pre, r, NAMES[engine.value] + ', ' + r.ms.toFixed(1) + ' ms'); };
  section.querySelector('.run').onclick = run;
  section.querySelector('.reset').onclick = () => { ta.value = original; pre.textContent = ''; };
  const showText = (fn) => { try { pre.textContent = fn(ta.value); } catch (e) { pre.textContent = e.message; } };
  if (section.querySelector('.bytecode')) section.querySelector('.bytecode').onclick = () => showText(Pebble.bytecode);
  if (section.querySelector('.tojs')) section.querySelector('.tojs').onclick = () => showText(Pebble.toJS);
  section.querySelector('.step').onclick = () => { location.href = 'debugger.html#code=' + encodeURIComponent(ta.value); };
  section.querySelector('.race').onclick = () => {
    const rs = ['tree', 'vm', 'js'].map((n) => runOnce(n, ta.value));
    const key = (r) => JSON.stringify([r.lines, r.error]);
    const agree = rs.every((r) => key(r) === key(rs[0]));
    render(pre, rs[0], (agree ? 'all three engines agree' : 'ENGINES DISAGREE') + ': ' +
      ['tree', 'vm', 'js'].map((n, i) => NAMES[n] + ' ' + rs[i].ms.toFixed(1) + ' ms').join(', '));
  };
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    if (e.key === 'Escape') { e.target.dataset.tabOut = '1'; return; }
    if (e.key === 'Tab' && (e.shiftKey || e.target.dataset.tabOut)) { delete e.target.dataset.tabOut; return; }
    delete e.target.dataset.tabOut;
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); }
  });
}
</script>
</body>
</html>
`;

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'index.html'), PAGE);
  console.log(`wrote index.html (${(PAGE.length / 1024).toFixed(0)} KB, ${TOUR.length} sections)`);
}
module.exports = { TOUR, page: () => PAGE };
