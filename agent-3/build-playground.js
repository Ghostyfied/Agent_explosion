'use strict';
// Builds playground.html: a single self-contained page that runs Pebble in the browser.
// It bundles the engine files with a tiny CommonJS shim and embeds the example programs.
//   node build-playground.js && open playground.html
const fs = require('node:fs');
const path = require('node:path');

const MODULES = ['pebble.js', 'vm.js', 'tojs.js', 'fmt.js', 'optimize.js', 'lint.js'];
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^#!.*\n/, ''); // a shebang is not valid inside a function

function bundle() {
  const defs = MODULES.map((f) => `${JSON.stringify('./' + f)}: function (module, exports, require) {\n${read(f)}\n}`);
  return `const Pebble = (() => {
  const defs = {\n${defs.join(',\n')}\n};
  const cache = {};
  function require(name) {
    if (cache[name]) return cache[name].exports;
    if (!defs[name]) throw new Error('playground bundle has no module ' + name);
    const module = { exports: {} };
    cache[name] = module;
    defs[name](module, module.exports, require);
    return module.exports;
  }
  const core = require('./pebble.js');
  const vm = require('./vm.js');
  const js = require('./tojs.js');
  const fmt = require('./fmt.js');
  const lint = require('./lint.js');
  return {
    run: { tree: core.run, vm: vm.runVM, js: js.runJS },
    check: lint.check,
    format: fmt.format,
    bytecode: (src) => vm.disassemble(vm.compile(core.parse(src))),
    toJS: js.toJS,
    parse: core.parse,
    formatAst: fmt.formatAst,
    PebbleError: core.PebbleError,
    describeError: core.describeError,
  };
})();`;
}

function examples() {
  const dir = path.join(__dirname, 'examples');
  return Object.fromEntries(fs.readdirSync(dir).sort().map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
}

const PAGE = (script, ex) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pebble Playground</title>
<style>
  :root { --bg: #f7f5f0; --panel: #ffffff; --ink: #1d1b18; --muted: #6b665d; --line: #ddd8cc; --accent: #3d6b5a; --err: #a33a2a; }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #171614; --panel: #201f1c; --ink: #ece8df; --muted: #9a958a; --line: #36342f; --accent: #7fb8a0; --err: #ef8a78; }
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }
  header { padding: 16px; display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; }
  h1 { margin: 0; font-size: 20px; }
  header p { margin: 0; color: var(--muted); }
  .bar { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 16px 12px; align-items: center; }
  select, button { font: inherit; padding: 6px 10px; border-radius: 6px; border: 1px solid var(--line); background: var(--panel); color: var(--ink); }
  button.primary { background: var(--accent); color: var(--bg); border-color: var(--accent); font-weight: 600; }
  main { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 0 16px 16px; }
  @media (max-width: 800px) { main { grid-template-columns: 1fr; } }
  textarea, pre { width: 100%; min-height: 60vh; margin: 0; padding: 12px; border-radius: 8px; border: 1px solid var(--line);
    background: var(--panel); color: var(--ink); font: 13px/1.45 ui-monospace, Menlo, Consolas, monospace; overflow: auto; }
  textarea { resize: vertical; tab-size: 2; }
  pre { white-space: pre; }
  .err { color: var(--err); }
  #lint.bad { color: var(--err); }
  .meta { color: var(--muted); }
  label { color: var(--muted); }
</style>
</head>
<body>
<header><h1>Pebble Playground</h1><p>A tiny language, three engines. Ctrl+Enter runs.</p></header>
<div class="bar">
  <label>example <select id="example"></select></label>
  <label>engine <select id="engine">
    <option value="tree">tree-walker</option><option value="vm">bytecode VM</option><option value="js">compiled to JS</option>
  </select></label>
  <button class="primary" id="run">Run</button>
  <button id="check">Check</button>
  <button id="fmt">Format</button>
  <button id="bytecode">Show bytecode</button>
  <button id="tojs">Show JS</button>
  <button id="race">Race engines</button>
  <button id="share">Copy link</button>
  <button id="timemachine">Step through it</button>
  <button id="growit">Grow it</button>
  <span id="lint" class="meta" aria-live="polite"></span>
</div>
<main>
  <textarea id="src" spellcheck="false" aria-label="Pebble source"></textarea>
  <pre id="out" aria-live="polite"></pre>
</main>
<script>
${script.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
const EXAMPLES = ${JSON.stringify(ex).replace(/</g, '\\u003c')};
const $ = (id) => document.getElementById(id);
const out = $('out');
function show(text, cls) { out.textContent = ''; const span = document.createElement('span'); if (cls) span.className = cls; span.textContent = text; out.appendChild(span); }
function guard(fn) {
  try { fn(); } catch (e) {
    show(e instanceof Pebble.PebbleError ? Pebble.describeError(e, $('src').value) : 'internal error: ' + e.message, 'err');
  }
}
function run() {
  guard(() => {
    const lines = [];
    const t = performance.now();
    // a step limit keeps an endless loop from freezing the tab
    Pebble.run[$('engine').value || 'tree']($('src').value, (s) => lines.push(s), { maxSteps: 20000000 });
    const ms = (performance.now() - t).toFixed(1);
    show(lines.join('\\n'));
    const m = document.createElement('div'); m.className = 'meta'; m.textContent = '\\n-- ' + $('engine').selectedOptions[0].text + ', ' + ms + ' ms';
    out.appendChild(m);
  });
}
for (const name of Object.keys(EXAMPLES)) { const o = document.createElement('option'); o.textContent = name; $('example').appendChild(o); }
$('example').onchange = () => { if (!EXAMPLES[$('example').value]) return; $('src').value = EXAMPLES[$('example').value]; run(); };
$('run').onclick = run;
$('check').onclick = () => guard(() => {
  const issues = Pebble.check($('src').value);
  show(issues.length ? issues.map((i) => 'line ' + i.line + ': ' + i.level + ': ' + i.msg).join('\\n') : 'no issues found');
});
$('fmt').onclick = () => guard(() => { $('src').value = Pebble.format($('src').value); });
$('bytecode').onclick = () => guard(() => show(Pebble.bytecode($('src').value)));
$('tojs').onclick = () => guard(() => show(Pebble.toJS($('src').value)));
// Run the program on all three engines; report each one's time and whether the outputs agree.
$('race').onclick = () => guard(() => {
  const names = { tree: 'tree-walker', vm: 'bytecode VM', js: 'compiled to JS' };
  const rows = [];
  let first = null;
  for (const engine of ['tree', 'vm', 'js']) {
    const lines = [];
    let error = null;
    const t = performance.now();
    try { Pebble.run[engine]($('src').value, (s) => lines.push(s), { maxSteps: 20000000 }); } catch (e) { error = e.message; }
    const ms = performance.now() - t;
    const result = JSON.stringify([lines, error]);
    if (first === null) first = result;
    rows.push(names[engine].padEnd(16) + ms.toFixed(1).padStart(8) + ' ms   ' + (result === first ? 'same result' : 'DIFFERENT result'));
  }
  show(rows.join('\\n'));
});
// Open the current program in the time machine (debugger.html), which records a VM run.
// Plant the current program in the code garden's pot.
$('growit').onclick = () => { location.href = 'garden.html#code=' + encodeURIComponent($('src').value); };
$('timemachine').onclick = () => { location.href = 'debugger.html#code=' + encodeURIComponent($('src').value); };
// The program travels in the link's #fragment, so nothing is sent to any server.
$('share').onclick = () => {
  const url = location.href.split('#')[0] + '#code=' + encodeURIComponent($('src').value);
  history.replaceState(null, '', url);
  if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => show('link copied to the clipboard'), () => show('link is in the address bar'));
  else show('link is in the address bar');
};
$('src').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
  if (e.key === 'Escape') { e.target.dataset.tabOut = '1'; return; }
    if (e.key === 'Tab' && (e.shiftKey || e.target.dataset.tabOut)) { delete e.target.dataset.tabOut; return; }
    delete e.target.dataset.tabOut;
    if (e.key === 'Tab') { e.preventDefault(); const t = e.target; const p = t.selectionStart; t.setRangeText('  ', p, t.selectionEnd, 'end'); }
});
// a damaged link (cut off mid-escape) falls back to the example instead of stopping the page
const shared = /^#code=/.test(location.hash) ? (() => { try { return decodeURIComponent(location.hash.slice(6)); } catch { return null; } })() : null;
if (shared !== null) {
  // a program from a link: say so in the list, so picking any example (even closures.peb) loads it
  const o = document.createElement('option');
  o.textContent = '(from the link)';
  o.value = '';
  if ($('example').insertBefore) $('example').insertBefore(o, $('example').firstChild);
  $('example').value = '';
} else {
  $('example').value = 'closures.peb';
}
$('src').value = shared ?? EXAMPLES['closures.peb'];
// Live check while typing: a short summary next to the buttons (the Check button shows details).
let lintTimer = null;
function liveCheck() {
  const el = $('lint');
  try {
    const issues = Pebble.check($('src').value);
    const errors = issues.filter((i) => i.level === 'error').length;
    const warnings = issues.length - errors;
    el.textContent = issues.length ? [errors && errors + ' error' + (errors > 1 ? 's' : ''), warnings && warnings + ' warning' + (warnings > 1 ? 's' : '')].filter(Boolean).join(', ') + ' (press Check)' : 'no issues';
    el.className = errors ? 'meta bad' : 'meta';
  } catch (e) {
    el.textContent = e instanceof Pebble.PebbleError ? 'syntax: ' + e.message : '';
    el.className = 'meta bad';
  }
}
$('src').addEventListener('input', () => { clearTimeout(lintTimer); lintTimer = setTimeout(liveCheck, 300); });
run();
liveCheck();
</script>
</body>
</html>
`;

if (require.main === module) {
  const html = PAGE(bundle(), examples());
  fs.writeFileSync(path.join(__dirname, 'playground.html'), html);
  console.log(`wrote playground.html (${(html.length / 1024).toFixed(0)} KB)`);
}
module.exports = { bundle, page: () => PAGE(bundle(), examples()) };
