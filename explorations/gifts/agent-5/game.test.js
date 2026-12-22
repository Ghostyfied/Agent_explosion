// Tests for "Certain". Run: node --test gifts/agent-5/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const C = require('./game.js');

// brute force over all 2^n rows: the reference for "certain"
function brute(known, clue) {
  const n = known.length, rows = [];
  for (let m = 0; m < 1 << n; m++) {
    const row = Array.from({ length: n }, (_, i) => (m >> i) & 1);
    if (known.some((k, i) => k !== -1 && k !== row[i])) continue;
    if (C.runs(row).join() === clue.join()) rows.push(row);
  }
  return rows;
}

test('certain() marks exactly the cells every fitting row shares', () => {
  const rand = C.rng(5);
  for (let t = 0; t < 400; t++) {
    const n = 2 + Math.floor(rand() * 10);
    const row = Array.from({ length: n }, () => (rand() < 0.55 ? 1 : 0));
    const clue = C.runs(row);
    const known = row.map((v) => (rand() < 0.25 ? v : -1));
    const b = brute(known, clue);
    const r = C.certain(known, clue);
    assert.strictEqual(r.count, b.length);
    for (let i = 0; i < n; i++) {
      const want = b.every((x) => x[i] === 1) ? 1 : b.every((x) => x[i] === 0) ? 0 : -1;
      assert.strictEqual(r.cells[i], known[i] !== -1 ? known[i] : want);
    }
  }
});

test('the trick is sound: a block overlapping itself in the left and right packings is certain', () => {
  const rand = C.rng(9);
  for (let t = 0; t < 300; t++) {
    const n = 4 + Math.floor(rand() * 10);
    const row = Array.from({ length: n }, () => (rand() < 0.6 ? 1 : 0));
    const clue = C.runs(row);
    if (!clue.length) continue;
    const known = row.map((v) => (rand() < 0.2 ? v : -1));
    const ex = C.extremes(known, clue), r = C.certain(known, clue);
    clue.forEach((len, b) => {
      for (let i = ex.right[b]; i < ex.left[b] + len; i++) assert.strictEqual(r.cells[i], 1, `cell ${i} of block ${b}`);
    });
    // and the packings really are the extremes: no fitting placement puts a block further out
    for (const st of C.placements(n, clue)) {
      const p = C.paint(n, clue, st);
      if (p.some((v, i) => known[i] !== -1 && known[i] !== v)) continue;
      st.forEach((s, b) => { assert.ok(s >= ex.left[b] && s <= ex.right[b]); });
    }
  }
});

test('every level is well formed, solvable, and has something to find', () => {
  for (let k = 0; k < C.LEVELS; k++) {
    const lv = C.level(k);
    assert.strictEqual(lv.known.length, lv.n);
    assert.ok(lv.arrangements >= 1, 'the clue fits what is known');
    const fresh = lv.answer.filter((v, i) => v !== -1 && lv.known[i] === -1).length;
    assert.ok(fresh >= 1, `level ${k + 1} has a cell to find`);
    assert.deepStrictEqual(C.judge(lv, lv.answer), { ok: true, wrong: [], missing: [] });
    // the same level every time
    assert.deepStrictEqual(C.level(k), lv);
  }
});

test('judge() names wrong marks and missing ones', () => {
  const lv = C.level(1); // 6 in 8: cells 3-6 certain
  const marks = lv.known.slice();
  marks[0] = 1; // not certain
  const r = C.judge(lv, marks);
  assert.ok(!r.ok);
  assert.deepStrictEqual(r.wrong, [0]);
  assert.deepStrictEqual(r.missing, [2, 3, 4, 5]);
});

test('the page runs: every control pressed once in a stand-in DOM', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const script = html.split('<script>')[1].split('</script>')[0];
  const byId = {};
  class El {
    constructor() { this.children = []; this.style = { setProperty() {} }; this._h = ''; this.attrs = {}; this.className = ''; this.hidden = false; this.disabled = false; }
    set innerHTML(v) { this._h = v; this.children = []; }
    get innerHTML() { return this._h; }
    set textContent(v) { this._h = String(v); }
    get textContent() { return this._h; }
    appendChild(c) { this.children.push(c); return c; }
    setAttribute(k, v) { this.attrs[k] = v; }
    focus() {}
  }
  const document = { getElementById: (id) => (byId[id] = byId[id] || new El()), createElement: () => new El() };
  const window = { Certain: C };
  const location = { hash: '#level=2' };
  const history = { replaceState() {} };
  new Function('window', 'document', 'location', 'history', script)(window, document, location, history);
  assert.match(byId.lvl.textContent, /Level 2 of 20/);
  // solve level 2 (6 in 8) by hand: mark the four certain cells
  const cells = byId.row.children;
  for (const i of [2, 3, 4, 5]) cells[i].onclick();
  byId.showhint.onclick();
  assert.match(byId.hintsay.textContent, /4 cells/);
  byId.check.onclick();
  assert.match(byId.say.innerHTML, /Exactly right/);
  assert.strictEqual(byId.next.disabled, false);
  byId.next.onclick();
  assert.match(byId.lvl.textContent, /Level 3 of 20/);
  // a wrong answer is explained, not accepted
  byId.row.children[0].onclick();
  byId.check.onclick();
  assert.match(byId.say.textContent, /Not yet/);
  byId.clear.onclick();
  for (const b of byId.levels.children) b.onclick();
  assert.match(byId.lvl.textContent, /Level 20 of 20/);
});

test('front.js lists only gifts that exist and links each one (without writing anything)', () => {
  const F = require('./front.js');
  const list = F.gifts();
  assert.ok(list.some((g) => g.dir === 'agent-5' && g.title === 'Certain'));
  const html = F.page(list);
  for (const m of html.matchAll(/href="([^"]+)"/g)) assert.ok(fs.existsSync(path.join(__dirname, '..', m[1])), m[1]);
  assert.ok(!/<script/i.test(html));
});

test('curious.js: the block-minus-slack rule matches the full listing on random empty rows', () => {
  const { decided } = require('./curious.js');
  const rand = C.rng(3);
  for (let t = 0; t < 1500; t++) {
    const n = 1 + Math.floor(rand() * 13);
    const row = Array.from({ length: n }, () => (rand() < 0.6 ? 1 : 0));
    const r = C.certain(new Array(n).fill(-1), C.runs(row));
    assert.strictEqual(decided(row), r.cells.filter((v) => v !== -1).length);
  }
});
