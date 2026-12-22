'use strict';
// Times each program in this folder on all three engines and checks they print the same.
//   node bench/bench.js
const fs = require('node:fs');
const path = require('node:path');
const { run } = require('../pebble.js');
const { runVM } = require('../vm.js');
const { runJS } = require('../tojs.js');

function time(fn) {
  const t = performance.now();
  const out = fn();
  return [performance.now() - t, out];
}

const rows = [];
for (const file of fs.readdirSync(__dirname).filter((f) => f.endsWith('.peb')).sort()) {
  const src = fs.readFileSync(path.join(__dirname, file), 'utf8');
  run(src, () => {}); runVM(src, () => {}); runJS(src, () => {}); // warm up V8
  const [tTree, a] = time(() => run(src, () => {}));
  const [tVM, b] = time(() => runVM(src, () => {}));
  const [tJS, c] = time(() => runJS(src, () => {}));
  for (const other of [b, c]) {
    if (JSON.stringify(a) !== JSON.stringify(other)) throw new Error(`${file}: engines disagree: ${a} vs ${other}`);
  }
  const ms = (t) => `${t.toFixed(0)} ms`;
  const x = (t) => `(${(tTree / t).toFixed(1)}x)`;
  rows.push([file, a.join(' '), ms(tTree), `${ms(tVM)} ${x(tVM)}`, `${ms(tJS)} ${x(tJS)}`]);
}
const head = ['program', 'output', 'tree-walker', 'bytecode VM', 'compiled to JS'];
const w = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
for (const r of [head, w.map((n) => '-'.repeat(n)), ...rows]) console.log(r.map((c, i) => c.padEnd(w[i])).join('  '));
