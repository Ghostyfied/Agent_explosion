'use strict';
// node --test pairs/2-10/
// Every twin shown on the page must really share its poem's picross numbers and differ from it,
// and every count must match an independent brute force for the small Hiawatha blocks.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8'), ctx);
const D = ctx.window.RHYTHMS;
const runs = (line) => { const o = []; let r = 0; for (const v of line) { if (v === '1') r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };
const numbers = (rows) => JSON.stringify({ r: rows.map(runs), c: [...rows[0]].map((_, x) => runs(rows.map((row) => row[x]))) });

test('every twin on the page shares its poem\'s numbers and differs from it', () => {
  let twins = 0;
  for (const it of D.items) {
    assert.strictEqual(it.grid.length, it.lines.length, it.title);
    if (it.cls !== 'twins') continue;
    twins++;
    assert.strictEqual(numbers(it.twin), numbers(it.grid), `${it.title} ${it.reading}`);
    let d = 0;
    it.grid.forEach((r, y) => [...r].forEach((v, x) => { if (v !== it.twin[y][x]) d++; }));
    assert.strictEqual(d, it.differ);
    assert.ok(d >= 4);
  }
  assert.ok(twins > 10);
});

test('the Hiawatha blocks\' counts agree with brute force over every rhythm of the same size', () => {
  for (const it of D.items.filter((x) => x.title.startsWith('Hiawatha'))) {
    const h = it.grid.length, w = it.grid[0].length, want = numbers(it.grid);
    const rowsOk = it.grid.map((r) => { const o = []; for (let m = 0; m < 1 << w; m++) { const s = [...Array(w)].map((_, i) => ((m >> i) & 1 ? '1' : '0')).join(''); if (runs(s) === runs(r)) o.push(s); } return o; });
    let count = 0;
    (function go(y, acc) {
      if (y === h) { if (numbers(acc) === want) count++; return; }
      for (const s of rowsOk[y]) go(y + 1, acc.concat([s]));
    })(0, []);
    if (it.complete === false) assert.ok(count >= it.count); else assert.strictEqual(count, it.count, it.title);
  }
});
