'use strict';
// node --test gifts/agent-10/
// Every puzzle must really have exactly two answers, the two stored answers must both fit its
// numbers and differ where data.js says, and the page script must play a puzzle to the end.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dataSrc = fs.readFileSync(path.join(__dirname, 'data.js'), 'utf8');
const ctx = { window: {} };
vm.runInNewContext(dataSrc, ctx);
const T = ctx.window.TWINS;
const runs = (line) => { const o = []; let r = 0; for (const v of line) { if (v === 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
const grid = (rows) => rows.map((r) => [...r].map(Number));
const clues = (g) => ({ rows: g.map(runs), cols: g[0].map((_, x) => runs(g.map((r) => r[x]))) });

test('eight puzzles, each with two different stored answers that fit its numbers', () => {
  assert.strictEqual(T.length, 8);
  for (const t of T) {
    const a = grid(t.a), b = grid(t.b);
    // compared as JSON: data.js runs in its own context, so its arrays have another prototype
    const want = JSON.stringify({ rows: t.rows, cols: t.cols });
    assert.strictEqual(JSON.stringify(clues(a)), want);
    assert.strictEqual(JSON.stringify(clues(b)), want);
    let d = 0;
    a.forEach((r, y) => r.forEach((v, x) => { if (v !== b[y][x]) d++; }));
    assert.strictEqual(d, t.differ);
    if (t.kind === 'swap') assert.strictEqual(d, 4);
  }
});

test('an independent brute-force count finds exactly two answers for the 5x5 and 8x8 puzzles', () => {
  // every combination of row layouts (each row: every line of its length with that row's runs),
  // keeping those whose columns also match; no solver involved
  const layouts = (clue, n) => { const out = []; for (let m = 0; m < 1 << n; m++) { const line = Array.from({ length: n }, (_, i) => (m >> i) & 1); if (runs(line).join() === clue.join()) out.push(line); } return out; };
  for (const t of T.filter((x) => x.size <= 8)) {
    const n = t.size, opts = t.rows.map((r) => layouts(r, n));
    let count = 0;
    const colPrefixOk = (g, k) => t.cols.every((clue, x) => {
      // a column built from the first k rows must be a prefix of some line with that clue
      const col = g.slice(0, k).map((r) => r[x]);
      const done = runs(col), open = col[k - 1] === 1;
      const closed = open ? done.slice(0, -1) : done;
      if (closed.length > clue.length || closed.some((v, i) => v !== clue[i])) return false;
      if (open && (done.length > clue.length || done[done.length - 1] > clue[done.length - 1])) return false;
      if (k === n) return done.join() === clue.join();
      return true;
    });
    const g = [];
    (function go(y) {
      if (y === n) { count++; return; }
      for (const line of opts[y]) { g[y] = line; if (colPrefixOk(g, y + 1)) go(y + 1); }
    })(0);
    assert.strictEqual(count, 2, t.source);
  }
});

test('what line logic decides agrees with both answers', () => {
  for (const t of T) {
    t.logic.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      assert.strictEqual(t.a[y][x], ch);
      assert.strictEqual(t.b[y][x], ch);
    }));
    const open = t.logic.join('').split('.').length - 1;
    assert.ok(open >= t.differ, 'every differing cell is one line logic leaves open');
  }
});

test('the page script plays puzzle 1 to the end in a small fake page', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  const els = {};
  const mk = (tag) => {
    const e = { tag, children: [], dataset: {}, style: { setProperty() {} }, listeners: {}, hidden: false, textContent: '', _html: '',
      classList: { s: new Set(), add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); }, toggle(c, on) { if (on === undefined ? !this.s.has(c) : on) this.s.add(c); else this.s.delete(c); }, contains(c) { return this.s.has(c); } },
      appendChild(c) { this.children.push(c); return c; }, setAttribute() {}, addEventListener(t, f) { this.listeners[t] = f; },
      querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children) { if ((sel === 'td.rc' && c.className === 'rc') || (sel === 'td.cc' && c.className === 'cc')) out.push(c); walk(c); } }; walk(this); return out; },
    };
    Object.defineProperty(e, 'innerHTML', { get() { return this._html; }, set(v) { this._html = v; if (v === '') this.children = []; } });
    return e;
  };
  for (const id of ids) els[id] = mk('div');
  const document = { getElementById: (id) => els[id] || null, createElement: mk, querySelectorAll: () => [], addEventListener() {} };
  const window = { TWINS: T, innerWidth: 390, addEventListener() {} };
  const storage = {};
  const localStorage = { getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = String(v); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'twins.js'), 'utf8'), { window, document, localStorage, JSON, Math, Array, String, Set, Object });
  // find the cells of each board: board > table > rows (first is the clue row) > cells after the row clue
  const cellsOf = (id) => els[id].children[0].children.slice(1).map((tr) => tr.children.slice(1));
  const play = (id, rows) => rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '1') cellsOf(id)[y][x].listeners.click(); }));
  play('boardA', T[0].a);
  assert.match(els.status.textContent, /One picture found/);
  play('boardB', T[0].b);
  assert.match(els.status.textContent, /solved/);
  assert.strictEqual(els.reveal.hidden, false);
  assert.match(els.reveal.innerHTML, /four cells/);
});

test('the browser copy of the solver finds a twin for two diagonal cells and none for an L', () => {
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'solver.js'), 'utf8'), { window: w, Date, Math, Set, Map, Array, Int8Array, Uint8Array });
  const S = w.Solver;
  const pic = (cells, n = 6) => { const g = Array.from({ length: n }, () => new Array(n).fill(false)); cells.forEach(([y, x]) => { g[y][x] = true; }); return g; };
  const diag = pic([[0, 0], [1, 1]]);
  assert.strictEqual(S.countSolutions(S.cluesOf(diag), null, { limit: 3 }).count, 2);
  assert.ok(S.findCornerSwap(diag, S.cluesOf(diag)));
  const L = pic([[0, 0], [1, 0], [2, 0], [2, 1]]);
  assert.strictEqual(S.countSolutions(S.cluesOf(L), null, { limit: 3 }).count, 1);
  assert.ok(S.propagate(S.cluesOf(L), S.blank(S.cluesOf(L))).solved);
});
