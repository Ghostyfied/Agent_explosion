'use strict';
// The lessons teach what they say: each row's answer is what line logic can know, and each one
// needs exactly the idea its title names; the closing picture is fair and needs all four ideas.
const test = require('node:test');
const assert = require('node:assert');
const D = require('./deduce.js');
const U = -1, E = 0, F = 1;
const line = (n, given) => { const l = new Array(n).fill(U); Object.entries(given).forEach(([i, v]) => { l[+i] = v; }); return l; };

test('lesson 1, no room to spare: the whole row is decided', () => {
  assert.deepStrictEqual(D.solveLine([4, 5], line(10, {})), [F, F, F, F, E, F, F, F, F, F]);
  assert.strictEqual(D.kindOf([4, 5], line(10, {}), 10), 'exact');
});
test('lesson 2, overlap: cells 4 to 7 and nothing else', () => {
  assert.deepStrictEqual(D.solveLine([7], line(10, {})), [U, U, U, F, F, F, F, U, U, U]);
  assert.strictEqual(D.kindOf([7], line(10, {}), 10), 'overlap');
});
test('lesson 3, finished line: every other cell is empty', () => {
  const g = line(8, { 1: F, 2: F, 6: F });
  assert.deepStrictEqual(D.solveLine([2, 1], g), [E, F, F, E, E, E, F, E]);
  assert.strictEqual(D.kindOf([2, 1], g, 8), 'finish');
});
test('lesson 4, help from across: one empty cell decides the line, which alone gives nothing', () => {
  assert.ok(D.solveLine([4], line(8, {})).every((v) => v === U));
  const g = line(8, { 3: E });
  assert.deepStrictEqual(D.solveLine([4], g), [E, E, E, E, F, F, F, F]);
  assert.strictEqual(D.kindOf([4], g, 8), 'reason');
});
test('every picture of step 5 is fair, and together they use all four ideas', () => {
  const html = require('node:fs').readFileSync(require('node:path').join(__dirname, 'index.html'), 'utf8');
  const block = html.slice(html.indexOf('const PICTURES = ['), html.indexOf('];', html.indexOf('const PICTURES = [')) + 2);
  const PICTURES = new Function(block + ' return PICTURES;')();
  assert.strictEqual(PICTURES.length, 5);
  const used = new Set();
  for (const p of PICTURES) {
    const s = D.steps(D.cluesOf(p.rows.map((r) => [...r].map((c) => (c === '#' ? 1 : 0)))));
    assert.ok(s.solved, p.name);
    Object.entries(s.counts).forEach(([k, v]) => { if (v) used.add(k); });
  }
  assert.deepStrictEqual([...used].sort(), ['exact', 'finish', 'overlap', 'reason']);
});

// The census page's claims, checked against the files the census scripts wrote.
const census = (f) => require(`./census/${f}`);
test('census: reading order never changes which pictures are fair, and rows-first passes match census.js', () => {
  for (const n of [4, 5]) {
    const c = census(`census-${n}.json`), o = census(`order-${n}.json`);
    assert.strictEqual(o.fair, c.fair);
    assert.deepStrictEqual(o.hist.rowsFirst, c.passes);
    assert.deepStrictEqual(o.hist.colsFirst, c.passes);
    assert.strictEqual(o.maxGap, 1);
  }
});
test('census: the order-free champion 5x5 is one shape in all 8 of its turns and mirrors, and it really takes 16 rounds', () => {
  const o = census('order-5.json').deepest.together;
  assert.strictEqual(o.value, 16);
  assert.strictEqual(o.count, 8);
  const g = o.examples[0].map((r) => [...r].map(Number));
  const rot = (m) => m[0].map((_, x) => m.map((r) => r[x]).reverse());
  const flip = (m) => m.map((r) => r.slice().reverse());
  const key = (m) => m.map((r) => r.join('')).join('/');
  const orbit = new Set(); let m = g;
  for (let i = 0; i < 4; i++) { orbit.add(key(m)); orbit.add(key(flip(m))); m = rot(m); }
  assert.deepStrictEqual([...orbit].sort(), o.examples.map((e) => e.join('/')).sort());
  // replay with deduce.js: every line looks at the same state, changes land together
  const cl = D.cluesOf(g); let s = g.map((r) => r.map(() => U)), rounds = 0;
  for (;;) {
    const next = s.map((r) => r.slice()); let changed = false;
    for (let y = 0; y < 5; y++) D.solveLine(cl.rows[y], s[y]).forEach((v, x) => { if (v !== s[y][x]) { next[y][x] = v; changed = true; } });
    for (let x = 0; x < 5; x++) D.solveLine(cl.cols[x], s.map((r) => r[x])).forEach((v, y) => { if (v !== s[y][x]) { next[y][x] = v; changed = true; } });
    if (!changed) break; s = next; rounds++;
  }
  assert.ok(s.flat().every((v) => v !== U));
  assert.strictEqual(rounds, 16);
});
test('census: the stubborn family matches census.js, and the "no cell decided" picture really is blind and unique', () => {
  const s = census('stubborn-5.json'), c = census('census-5.json');
  assert.strictEqual(s.stubborn, c.uniqueButGuess);
  assert.strictEqual(s.knownWhenStalled['0'], 1056);
  const g = s.extremes.leastKnown[0].map((r) => [...r].map(Number)), cl = D.cluesOf(g);
  const blank = [U, U, U, U, U];
  cl.rows.forEach((r) => assert.deepStrictEqual(D.solveLine(r, blank.slice()), blank));
  cl.cols.forEach((r) => assert.deepStrictEqual(D.solveLine(r, blank.slice()), blank));
  // brute force: exactly one 5x5 picture has these clues
  let fits = 0;
  for (let p = 0; p < 2 ** 25; p += 1) {
    const rows = [0, 1, 2, 3, 4].map((y) => (p >>> (5 * y)) & 31);
    if (rows.some((r, y) => D.cluesOf([[...Array(5)].map((_, x) => (r >> x) & 1)]).rows[0].join() !== cl.rows[y].join())) continue;
    const pic = rows.map((r) => [...Array(5)].map((_, x) => (r >> x) & 1));
    if (JSON.stringify(D.cluesOf(pic).cols) === JSON.stringify(cl.cols)) fits++;
  }
  assert.strictEqual(fits, 1);
});
