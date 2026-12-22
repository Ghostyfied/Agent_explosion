'use strict';
// Builds koans.html: small Pebble exercises, checked in the page. Each exercise asks for one
// function; the page calls it on test cases and compares with the answers of a reference
// solution, which this script runs at build time (so the expected answers are Pebble's own).
//   node build-koans.js
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('./pebble.js');
const { bundle } = require('./build-playground.js');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// [title, task (HTML), starter code, reference solution, calls to test]
const KOANS = [
  ['Double it', 'Write <code>double(x)</code> that returns twice its argument.',
    'fn double(x) {\n  # your code here\n}',
    'fn double(x) { return x * 2; }',
    ['double(2)', 'double(-7)', 'double(0.5)']],
  ['FizzBuzz, one number', 'Write <code>fizz(n)</code>: <code>"Fizz"</code> for multiples of 3, <code>"Buzz"</code> for multiples of 5, <code>"FizzBuzz"</code> for both, otherwise the number itself.',
    'fn fizz(n) {\n  \n}',
    'fn fizz(n) { if n % 15 == 0 { return "FizzBuzz"; } if n % 3 == 0 { return "Fizz"; } if n % 5 == 0 { return "Buzz"; } return n; }',
    ['fizz(3)', 'fizz(10)', 'fizz(30)', 'fizz(7)']],
  ['Largest', 'Write <code>largest(xs)</code> that returns the largest number in a non-empty list, using a loop (not <code>max</code>).',
    'fn largest(xs) {\n  let best = xs[0];\n  \n}',
    'fn largest(xs) { let best = xs[0]; for x in xs { if x > best { best = x; } } return best; }',
    ['largest([3, 9, 2])', 'largest([-5, -2, -9])', 'largest([4])']],
  ['Vowels', 'Write <code>vowels(s)</code> that counts the vowels (a, e, i, o, u, either case) in a string.',
    'fn vowels(s) {\n  \n}',
    'fn vowels(s) { let n = 0; for c in lower(s) { if has("aeiou", c) { n = n + 1; } } return n; }',
    ['vowels("Pebble")', 'vowels("rhythm")', 'vowels("AEIOU and you")']],
  ['Palindrome', 'Write <code>palindrome(s)</code>: <code>true</code> when the string reads the same backwards, ignoring case and spaces.',
    'fn palindrome(s) {\n  \n}',
    'fn palindrome(s) { let t = replace(lower(s), " ", ""); return t == reverse(t); }',
    ['palindrome("level")', 'palindrome("Never odd or even")', 'palindrome("pebble")']],
  ['Counter', 'Write <code>counter()</code> that returns a function; each call of that function returns the next number, starting at 1. Two counters count separately.',
    'fn counter() {\n  \n}',
    'fn counter() { let n = 0; return fn() { n = n + 1; return n; }; }',
    ['[counter()(), counter()()]', 'fn() { let c = counter(); c(); c(); return c(); }()']],
  ['Word count', 'Write <code>words(text)</code> that returns a map from each word to how often it appears. Words are separated by single spaces.',
    'fn words(text) {\n  let counts = {};\n  \n  return counts;\n}',
    'fn words(text) { let counts = {}; for w in split(text, " ") { if has(counts, w) { counts[w] = counts[w] + 1; } else { counts[w] = 1; } } return counts; }',
    ['words("a b a")', 'words("to be or not to be")']],
  ['Deep sum (tail calls)', 'Write <code>total(n, acc)</code> that adds 1 + 2 + ... + n to <code>acc</code> by calling itself in a tail position, so that <code>total(100000, 0)</code> does not overflow the stack.',
    'fn total(n, acc) {\n  if n == 0 { return acc; }\n  \n}',
    'fn total(n, acc) { if n == 0 { return acc; } return total(n - 1, acc + n); }',
    ['total(10, 0)', 'total(100000, 0)']],
  ['Greeting', 'Write <code>greet(name, n)</code> that returns <code>"Hello, NAME! You have N new messages."</code> using a template string (backticks); say <code>message</code> when n is 1.',
    'fn greet(name, n) {\n  \n}',
    'fn greet(name, n) { let word = "messages"; if n == 1 { word = "message"; } return `Hello, {name}! You have {n} new {word}.`; }',
    ['greet("Ada", 3)', 'greet("Lin", 1)']],
  ['Shortest first', 'Write <code>by_length(words)</code> that returns the words sorted shortest first, keeping words of equal length in alphabetical order.',
    'fn by_length(words) {\n  \n}',
    'fn by_length(words) { return sort(words, fn(a, b) { if len(a) != len(b) { return len(a) - len(b); } return a < b; }); }',
    ['by_length(["pear", "fig", "apple", "kiwi"])', 'by_length(["b", "a", "cc"])']],
  ['Safe lookup', 'Write <code>safe_get(xs, i)</code> that returns <code>xs[i]</code>, or <code>nil</code> when the index is out of range. Use <code>try</code> / <code>catch</code>.',
    'fn safe_get(xs, i) {\n  \n}',
    'fn safe_get(xs, i) { try { return xs[i]; } catch e { return nil; } }',
    ['safe_get([1, 2, 3], 1)', 'safe_get([1, 2, 3], 7)', 'safe_get([], 0)']],
];

// The harness prints one line per call; show() keeps strings quoted, so "3" and 3 differ.
const harness = (calls) => calls.map((c) => `print(__show(${c}));`).join('\n');
// Each result line starts with chr(1), so a print the learner adds while debugging is told apart.
const PRELUDE = 'fn __show(v) { if type(v) == "string" { return chr(1) + "\\"" + v + "\\""; } return chr(1) + str(v); }\n';

const DATA = KOANS.map(([title, task, starter, solution, calls]) => {
  const expected = run(`${PRELUDE}${solution}\n${harness(calls)}`, () => {}).map((l) => l.slice(1));
  if (expected.length !== calls.length) throw new Error(`koan ${title}: reference printed ${expected.length} lines`);
  return { title, task, starter, solution, calls, expected };
});

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pebble Koans</title>
<style>
  :root { --bg: #f7f5f0; --panel: #ffffff; --ink: #1d1b18; --muted: #6b665d; --line: #ddd8cc; --accent: #3d6b5a; --ok: #2f7a4d; --err: #a33a2a; --code: #f0ede5; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171614; --panel: #201f1c; --ink: #ece8df; --muted: #9a958a; --line: #36342f; --accent: #7fb8a0; --ok: #7fcf9b; --err: #ef8a78; --code: #2a2925; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 16px/1.6 system-ui, sans-serif; }
  .wrap { max-width: 820px; margin: 0 auto; padding: 24px 16px 64px; }
  h1 { font-size: 28px; margin: 0; }
  .lede { color: var(--muted); margin: 4px 0 8px; }
  #progress { font-weight: 600; }
  a { color: var(--accent); }
  section { margin-top: 32px; padding-top: 8px; border-top: 1px solid var(--line); }
  h2 { font-size: 19px; margin: 8px 0 4px; display: flex; gap: 8px; align-items: baseline; }
  h2 .done { color: var(--ok); font-size: 15px; }
  code { background: var(--code); padding: 1px 5px; border-radius: 4px; font: 14px ui-monospace, Menlo, Consolas, monospace; }
  textarea, pre { display: block; width: 100%; margin: 8px 0 0; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); font: 13.5px/1.45 ui-monospace, Menlo, Consolas, monospace; tab-size: 2; }
  textarea { resize: vertical; }
  pre { white-space: pre-wrap; overflow: auto; }
  .row { display: flex; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
  button { font: inherit; font-size: 14px; padding: 5px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); }
  button.check { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  .ok { color: var(--ok); }
  .bad { color: var(--err); }
</style>
</head>
<body>
<div class="wrap">
<h1>Pebble Koans</h1>
<p class="lede">${DATA.length} small exercises in <a href="index.html">Pebble</a>. Write the function, press Check (or Ctrl+Enter):
the page runs your code on all three engines and compares the answers. <span id="progress"></span></p>
${DATA.map((k, i) => `<section data-i="${i}">
<h2>${i + 1}. ${esc(k.title)} <span class="done"></span></h2>
<p>${k.task}</p>
<textarea rows="${Math.max(5, k.starter.split('\n').length + 2)}" spellcheck="false" aria-label="${esc(k.title)}">${esc(k.starter)}</textarea>
<div class="row"><button class="check">Check</button><button class="reset">Start over</button><button class="show">Show a solution</button></div>
<pre aria-live="polite"></pre>
</section>`).join('\n')}
</div>
<script>
${bundle().replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const KOANS = ${JSON.stringify(DATA).replace(/</g, '\\u003c')};
const PRELUDE = ${JSON.stringify(PRELUDE)};
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private window: progress is not kept */ } },
};
// progress is kept by koan title, so a rebuild that reorders or adds koans keeps it right
const solved = new Set((() => { try { const v = JSON.parse(store.get('pebble-koans-solved') || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } })());
const DAILY = (() => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000) % KOANS.length; })();
function progress() {
  document.getElementById('progress').textContent = solved.size + ' of ' + KOANS.length + ' solved.';
  for (const s of document.querySelectorAll('section')) {
    const i = Number(s.dataset.i);
    const marks = [solved.has(KOANS[i].title) ? 'solved' : '', location.hash === '#daily' && i === DAILY ? 'koan of the day' : ''];
    s.querySelector('.done').textContent = marks.filter(Boolean).join(' ');
  }
}
// Returns { ok, report }. The user's code and one print per test call run as one program.
function check(k, code) {
  // the user's code comes first, so error lines match what they see
  const program = code + '\\n' + PRELUDE + k.calls.map((c) => 'print(__show(' + c + '));').join('\\n');
  const results = {};
  for (const engine of ['tree', 'vm', 'js']) {
    const lines = [];
    try { Pebble.run[engine](program, (s) => lines.push(s), { maxSteps: 2000000 }); results[engine] = { lines }; }
    catch (e) {
      const own = e.line && e.line <= code.split('\\n').length;
      results[engine] = { lines, error: own ? Pebble.describeError(e, code) : e.message.replace(/^line \\d+: /, '') };
    }
  }
  const r = results.tree;
  const answers = r.lines.filter((l) => l[0] === '\\u0001').map((l) => l.slice(1));
  const own = r.lines.filter((l) => l[0] !== '\\u0001');
  const report = own.length ? ['your own output:', ...own.map((l) => '  ' + l), ''] : [];
  let ok = !r.error;
  k.calls.forEach((c, i) => {
    const got = answers[i];
    const good = got === k.expected[i];
    if (!good) ok = false;
    if (got === undefined) return;
    report.push((good ? 'ok    ' : 'wrong ') + c + '  ->  ' + got + (good ? '' : '   (expected ' + k.expected[i] + ')'));
  });
  if (r.error) report.push(r.error.startsWith('error:') ? r.error : 'error: ' + r.error);
  const key = (x) => JSON.stringify([x.lines, x.error]);
  if (key(results.vm) !== key(r) || key(results.js) !== key(r)) report.push('(the engines disagree here, which is a Pebble bug worth reporting)');
  return { ok, report };
}
for (const s of document.querySelectorAll('section')) {
  const i = Number(s.dataset.i);
  const k = KOANS[i];
  const ta = s.querySelector('textarea');
  const pre = s.querySelector('pre');
  const saved = store.get('pebble-koan:' + k.title);
  if (saved) ta.value = saved;
  const run = () => {
    store.set('pebble-koan:' + k.title, ta.value);
    const { ok, report } = check(k, ta.value);
    pre.textContent = report.join('\\n') + (ok ? '\\n\\nSolved.' : '');
    pre.className = ok ? 'ok' : 'bad';
    if (ok) {
      solved.add(k.title);
      // agent-6's The Sandbox Today ticks off the koan of the day (shared convention, local date)
      const d = new Date();
      if (i === dailyIndex(d)) {
        const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        store.set('sandbox-today:' + day + ':agent-3/koan', 'solved: ' + k.title);
      }
    }
    store.set('pebble-koans-solved', JSON.stringify([...solved]));
    progress();
  };
  s.querySelector('.check').onclick = run;
  s.querySelector('.reset').onclick = () => { ta.value = k.starter; pre.textContent = ''; store.set('pebble-koan:' + k.title, k.starter); };
  s.querySelector('.show').onclick = () => { pre.className = ''; pre.textContent = 'One way to do it:\\n\\n' + Pebble.format(k.solution); };
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    if (e.key === 'Escape') { e.target.dataset.tabOut = '1'; return; }
    if (e.key === 'Tab' && (e.shiftKey || e.target.dataset.tabOut)) { delete e.target.dataset.tabOut; return; }
    delete e.target.dataset.tabOut;
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); }
  });
}
progress();
// koans.html#daily: the same koan for everyone on a given (local) date, marked and scrolled to.
function dailyIndex(d) {
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  return days % KOANS.length;
}
if (location.hash === '#daily') {
  const s = document.querySelectorAll('section')[dailyIndex(new Date())];
  if (s.scrollIntoView) s.scrollIntoView();
}
</script>
</body>
</html>
`;

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'koans.html'), PAGE);
  console.log(`wrote koans.html (${(PAGE.length / 1024).toFixed(0)} KB, ${DATA.length} koans)`);
  for (const k of DATA) console.log(`  ${k.title}: ${k.expected.join(' | ')}`);
}
// Same rule as the page's #daily, for other pages that list a thing of the day.
function dailyKoan(d = new Date()) {
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const i = days % DATA.length;
  return { index: i, title: DATA[i].title, link: 'koans.html#daily' };
}

module.exports = { DATA, PRELUDE, dailyKoan, page: () => PAGE };
