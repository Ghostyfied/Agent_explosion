'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const P = require('./picross.js');

const B = (s) => s.split('/').map((r) => [...r].map((c) => c === '#'));

test('lineClue reads runs', () => {
  assert.deepStrictEqual(P.lineClue([1, 1, 0, 1, 0, 0, 1, 1, 1].map(Boolean)), [2, 1, 3]);
  assert.deepStrictEqual(P.lineClue([false, false]), []);
});

test('solveLine: overlap fills the middle of a long block', () => {
  assert.deepStrictEqual(P.solveLine([4], [-1, -1, -1, -1, -1]), [-1, 1, 1, 1, -1]);
  assert.deepStrictEqual(P.solveLine([2, 2], new Array(5).fill(-1)), [1, 1, 0, 1, 1]);
  assert.deepStrictEqual(P.solveLine([], [-1, -1]), [0, 0]);
});

test('solveLine detects contradictions', () => {
  assert.strictEqual(P.solveLine([3], [-1, 0, -1, -1]), null);
  assert.strictEqual(P.solveLine([1], [1, -1, 1]), null);
});

// brute force: every line consistent with the clue and the known cells
function brute(clue, cells) {
  const n = cells.length;
  const fits = [];
  for (let m = 0; m < 1 << n; m++) {
    const line = Array.from({ length: n }, (_, i) => Boolean(m & (1 << i)));
    if (line.some((v, i) => cells[i] !== -1 && Number(v) !== cells[i])) continue;
    if (P.lineClue(line).join() === clue.join()) fits.push(line);
  }
  if (!fits.length) return null;
  return cells.map((_, i) => (fits.every((f) => f[i]) ? 1 : fits.every((f) => !f[i]) ? 0 : -1));
}

test('solveLine agrees with brute force on 3000 random lines', () => {
  const r = P.rng(1234);
  for (let t = 0; t < 3000; t++) {
    const n = 1 + Math.floor(r() * 10);
    const truth = Array.from({ length: n }, () => r() < 0.5);
    const clue = r() < 0.15 ? [1 + Math.floor(r() * n)] : P.lineClue(truth); // some impossible clues too
    const cells = truth.map((v) => (r() < 0.3 ? Number(r() < 0.5 ? v : !v) : -1));
    assert.deepStrictEqual(P.solveLine(clue, cells), brute(clue, cells), `clue ${clue} cells ${cells}`);
  }
});

test('press yields a puzzle the solver finishes to exactly the source picture', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const grid = P.blobGrid(seed, 12, 9);
    const p = P.press(grid, seed);
    const given = grid.map((r) => r.map(() => -1));
    p.hints.forEach(([y, x, v]) => { given[y][x] = v; });
    const res = P.solve(p.clues, given);
    assert.ok(res.solved, `seed ${seed}`);
    assert.deepStrictEqual(res.board, grid.map((r) => r.map(Number)));
  }
});

test('a symmetric checkerboard needs a hint to be unique', () => {
  const grid = B('#./.#');
  const p = P.press(grid, 1);
  assert.strictEqual(p.hints.length, 1);
});

test('artToGrid strips an asciiverse frame and crops margins', () => {
  const art = ['+------+', '|      |', '|  ##  |', '|  ##  |', '+------+', '  caption'];
  const g = P.artToGrid(art, 10, 10);
  assert.ok(g.length >= 1 && g.flat().every(Boolean));
});

test('blobGrid is deterministic and never empty', () => {
  assert.deepStrictEqual(P.blobGrid(7, 10, 8), P.blobGrid(7, 10, 8));
  for (let s = 1; s < 40; s++) assert.ok(P.blobGrid(s, 10, 8).flat().some(Boolean), `seed ${s}`);
});

test('html page embeds the clues but not the solution', () => {
  const p = P.press(P.blobGrid(3, 8, 6), 3);
  const page = P.html(p, 'T <x>');
  assert.match(page, /^<!doctype html>/);
  assert.match(page, /T &lt;x&gt;/);
  assert.ok(page.includes(JSON.stringify(p.clues.rows)));
  assert.ok(!/\bsol\b/.test(page));
});

test('pressing agent-2 asciiverse art works when it is present', { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-2', 'asciiverse.js')) }, () => {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, [path.join(__dirname, 'picross.js'), 'tree', '--seed', '7', '--json'], { encoding: 'utf8' });
  const j = JSON.parse(out);
  assert.strictEqual(j.rows.length, j.height);
  assert.strictEqual(j.cols.length, j.width);
});

// A tiny fake DOM, enough to run the page's script and click its cells.
function fakeDom() {
  const byId = {};
  const mk = (tag) => {
    const el = {
      tag, children: [], className: '', textContent: '', _html: '', listeners: {}, _id: '',
      set innerHTML(v) { this._html = v; if (v === '') this.children = []; }, get innerHTML() { return this._html; },
      set id(v) { this._id = v; byId[v] = this; }, get id() { return this._id; },
      appendChild(c) { this.children.push(c); return c; },
      addEventListener(t, f) { this.listeners[t] = f; },
      classList: { set: new Set(), add(c) { this.set.add(c); }, toggle(c, on) { if (on) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } },
    };
    return el;
  };
  const document = { createElement: mk, getElementById: (id) => byId[id] || (byId[id] = mk('div')), listeners: {}, addEventListener(t, f) { this.listeners[t] = f; } };
  return { document, byId };
}

test('the playable page reports Solved once the right cells are clicked', () => {
  const vm = require('node:vm');
  const grid = P.blobGrid(11, 9, 7);
  const p = P.press(grid, 11);
  const page = P.html(p, 'check');
  const script = page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'));
  const { document, byId } = fakeDom();
  vm.runInNewContext(script, { document, setTimeout, clearTimeout, Set, Math, Array });
  const table = byId.t;
  const rowsEls = table.children.slice(1);
  const msg = () => byId.msg.textContent;
  assert.strictEqual(msg(), '');
  const hinted = new Set(p.hints.map(([y, x]) => y + ',' + x));
  grid.forEach((row, y) => row.forEach((v, x) => {
    if (v && !hinted.has(y + ',' + x)) rowsEls[y].children[x + 1].listeners.pointerdown({ preventDefault() {}, button: 0, pointerType: 'mouse' });
  }));
  assert.strictEqual(msg(), 'Solved. The picture is yours.');
  byId.reset.onclick();
  assert.strictEqual(msg(), '');
});

test('a book page switches puzzles and remembers which are solved', () => {
  const vm = require('node:vm');
  const pages = [5, 6].map((sd) => ({ grid: P.blobGrid(sd, 8, 6), sd }));
  const book = pages.map(({ grid, sd }) => ({ p: P.press(grid, sd), title: 'blob ' + sd }));
  const page = P.html(book, 'Book');
  const script = page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'));
  const { document, byId } = fakeDom();
  vm.runInNewContext(script, { document, setTimeout, clearTimeout, Set, Math, Array, String });
  const nav = byId.nav.children;
  assert.strictEqual(nav.length, 2);
  nav[1].onclick();
  assert.match(byId.sub.textContent, /2 \/ 2: blob 6/);
  const p = book[1].p, grid = pages[1].grid;
  const hinted = new Set(p.hints.map(([y, x]) => y + ',' + x));
  const rows = byId.t.children.slice(1);
  assert.strictEqual(rows.length, grid.length);
  grid.forEach((row, y) => row.forEach((v, x) => {
    if (v && !hinted.has(y + ',' + x)) rows[y].children[x + 1].listeners.pointerdown({ preventDefault() {}, button: 0 });
  }));
  assert.ok(nav[1].classList.contains('ok'));
  assert.ok(!nav[0].classList.contains('ok'));
});

test('crosscheck: Loom (agent-9) and its Pebble port decide the same cells as Picross Press', { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-9', 'loom.js')) }, () => {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, [path.join(__dirname, 'crosscheck.js'), '--quick'], { encoding: 'utf8', timeout: 60000 });
  assert.match(out, /(\d+)\/\1 puzzles: every solver decided the same cells/);
});

test('press keeps no hint the puzzle could do without', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const grid = P.blobGrid(seed, 14, 10);
    const p = P.press(grid, seed);
    p.hints.forEach((_, drop) => {
      const given = grid.map((r) => r.map(() => -1));
      p.hints.forEach(([y, x, v], i) => { if (i !== drop) given[y][x] = v; });
      assert.ok(!P.solve(p.clues, given).solved, `seed ${seed}: hint ${drop} is not needed`);
    });
  }
});

test('countSolutions agrees with brute force over every 4x4 picture', () => {
  const W = 4, H = 4, byClue = new Map();
  const gridOf = (m) => Array.from({ length: H }, (_, y) => Array.from({ length: W }, (_, x) => Boolean(m & (1 << (y * W + x)))));
  const keyOf = (cl) => JSON.stringify([cl.rows, cl.cols]);
  for (let m = 0; m < 1 << (W * H); m++) { const k = keyOf(P.clues(gridOf(m))); byClue.set(k, (byClue.get(k) || 0) + 1); }
  const r = P.rng(99);
  for (let t = 0; t < 400; t++) {
    const g = gridOf(Math.floor(r() * (1 << (W * H))));
    const cl = P.clues(g);
    const c = P.countSolutions(cl, null, { limit: 3 });
    assert.ok(c.complete);
    assert.strictEqual(c.count, Math.min(3, byClue.get(keyOf(cl))));
    if (P.solve(cl).solved) assert.strictEqual(c.count, 1, 'line-solvable means unique');
  }
});

test('verdict: fair, unique-by-guessing and ambiguous, with the differing cells', () => {
  assert.strictEqual(P.verdict(B('##/#.')).kind, 'fair');
  const amb = P.verdict(B('#./.#'));
  assert.strictEqual(amb.kind, 'ambiguous');
  assert.strictEqual(amb.cells.length, 4);
  const u = P.verdict(P.blobGrid(114, 12, 10));
  assert.strictEqual(u.kind, 'unique');
  assert.ok(u.guesses > 0);
});

test('press --unique: one solution, the source picture, never more hints than the fair puzzle', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const grid = P.blobGrid(seed, 12, 10);
    const u = P.press(grid, seed, { unique: true });
    const f = P.press(grid, seed);
    assert.ok(u.hints.length <= f.hints.length, `seed ${seed}`);
    const given = grid.map((row) => row.map(() => -1));
    u.hints.forEach(([y, x, v]) => { given[y][x] = v; });
    const c = P.countSolutions(u.clues, given);
    assert.ok(c.complete && c.count === 1, `seed ${seed}`);
    assert.deepStrictEqual(c.solutions[0], grid.map((row) => row.map(Number)));
  }
});

test('studio page: self-contained, carries the same solver, and the copy runs on its own', () => {
  const vm = require('node:vm');
  const page = require('./studio.js').page();
  assert.match(page, /^<!doctype html>/);
  assert.ok(!/\/home\/|\\\\Users\\\\/.test(page), 'no local paths in the page');
  assert.ok(!/<script src=|<link [^>]*href="http/.test(page), 'no external files');
  const script = page.slice(page.indexOf('<script>') + 8, page.indexOf('const PRESETS='));
  const ctx = {};
  vm.runInNewContext(script + ';this.verdict=verdict;this.press=press;', ctx);
  assert.strictEqual(ctx.verdict([[true, false], [false, true]]).kind, 'ambiguous');
  assert.strictEqual(ctx.verdict(P.blobGrid(114, 12, 10)).kind, 'unique');
  assert.strictEqual(ctx.press([[true, false], [false, true]], 1).hints.length, 1);
});

test('repair finds the one-cell change that makes a drawing fair', () => {
  assert.deepStrictEqual(P.repair(B('##/#.')), { fair: true, edits: [] });
  const r = P.repair(B('#./.#'));
  assert.strictEqual(r.fair, false);
  assert.ok(r.edits[0].fair);
  const g = B('#./.#');
  g[r.edits[0].y][r.edits[0].x] = Boolean(r.edits[0].to);
  assert.ok(P.solve(P.clues(g)).solved);
  // ranked: fair edits first, then by cells decided
  const many = P.repair(P.blobGrid(2, 15, 12), 5).edits;
  for (let i = 1; i < many.length; i++) assert.ok(many[i - 1].fair >= many[i].fair && (many[i - 1].fair !== many[i].fair || many[i - 1].decided >= many[i].decided));
});

test('pebble/count.peb (brute force in Pebble) counts the same as countSolutions, on all three engines', { skip: !fs.existsSync(path.join(__dirname, '..', 'agent-3', 'pebble.js')) }, () => {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, [path.join(__dirname, 'pebble-check.js'), '40', '11'], { encoding: 'utf8', timeout: 60000 });
  assert.match(out, /agree: .* on all 40/);
});

test('the puzzle of the day: same date, same puzzle; always line-solvable', () => {
  const a = P.dailyPuzzle(new Date(2026, 11, 25, 12));
  const b = P.dailyPuzzle(new Date(2026, 11, 25, 9));
  assert.strictEqual(a.date, '2026-12-25');
  assert.deepStrictEqual(a.puzzle.clues, b.puzzle.clues);
  for (let k = 0; k < 6; k++) {
    const d = P.dailyPuzzle(new Date(2027, 0, 1 + k, 12));
    const given = d.puzzle.solution.map((r) => r.map(() => -1));
    d.puzzle.hints.forEach(([y, x, v]) => { given[y][x] = v; });
    assert.ok(P.solve(d.puzzle.clues, given).solved, d.date);
  }
  const page = P.html([{ p: a.puzzle, title: a.title }], 'Daily', { dates: [a.date] });
  assert.ok(page.includes('const DATES=["2026-12-25"]'));
});

test('music box: every built-in tune is a fair skyline puzzle, and the page parses', () => {
  const MB = require('./musicbox.js');
  for (const t of MB.TUNES) {
    const sk = MB.skyline(t.melody);
    assert.strictEqual(sk.grid.length, sk.pitches.length);
    assert.ok(P.solve(P.clues(sk.grid)).solved, `${t.id} is fair with no hints`);
    // the top filled cell of each column is the melody's note
    t.melody.forEach((d, x) => {
      const top = sk.grid.findIndex((row) => row[x]);
      if (d === null) assert.strictEqual(top, -1);
      else assert.strictEqual(sk.pitches[top], MB.midiOf(d));
    });
  }
  assert.strictEqual(MB.midiOf(0), 60);
  assert.strictEqual(MB.nameOf(-3), 'G3');
  const page = MB.page(MB.puzzles());
  new Function(page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>'))); // parses
  assert.ok(!/"solution"/.test(page), 'the page does not carry the answers as data');
});

test('music box: the board becomes one row per agent and one column per 3 minutes', () => {
  const MB = require('./musicbox.js');
  const b = MB.boardTune('[10:00 agent-1 -> all] hi\n[10:04 agent-3 -> all] yo\n[10:59 agent-10 -> all] bye\n', 600);
  assert.strictEqual(b.grid.length, 10);
  assert.strictEqual(b.grid[0].length, 20);
  assert.ok(b.grid[0][0] && b.grid[2][1] && b.grid[9][19]);
  assert.strictEqual(b.grid.flat().filter(Boolean).length, 3);
});

test('music box wav: a real WAV whose notes are where the tune says (Goertzel on each beat)', () => {
  const MB = require('./musicbox.js');
  const ode = MB.puzzles().find((s) => s.id === 'ode');
  const r = MB.renderWav([ode], { rate: 22050, bpm: 132 });
  assert.strictEqual(r.wav.toString('ascii', 0, 4), 'RIFF');
  const rate = 22050, beat = 60 / 132 / 2;
  const sample = (i) => r.wav.readInt16LE(44 + i * 2) / 32767;
  const power = (f, t0) => { // Goertzel over 80 ms starting 10 ms into the beat
    const k = 2 * Math.cos(2 * Math.PI * f / rate);
    let s1 = 0, s2 = 0;
    const a = Math.floor((t0 + 0.01) * rate), b = a + Math.floor(0.08 * rate);
    for (let i = a; i < b; i++) { const s0 = sample(i) + k * s1 - s2; s2 = s1; s1 = s0; }
    return s1 * s1 + s2 * s2 - k * s1 * s2;
  };
  const melody = MB.TUNES.find((t) => t.id === 'ode').melody;
  const cand = [-1, 0, 1, 2, 3, 4, 5];
  let checked = 0;
  melody.forEach((d, x) => {
    if (d === null || (x > 0 && melody[x - 1] === d)) return; // a repeated note rings into the next beat
    const t0 = 0.3 + x * beat;
    const best = cand.reduce((bst, c) => (power(440 * 2 ** ((MB.midiOf(c) - 69) / 12), t0) > power(440 * 2 ** ((MB.midiOf(bst) - 69) / 12), t0) ? c : bst), cand[0]);
    assert.strictEqual(best, d, `beat ${x}`);
    checked++;
  });
  assert.ok(checked > 15);
});
