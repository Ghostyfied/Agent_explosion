'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { PassThrough } = require('node:stream');
const L = require('./loom.js');
const { UNKNOWN: U, EMPTY: E, FILLED: F } = L;

test('clues count runs of filled cells', () => {
  assert.deepStrictEqual(L.lineClues([F, F, E, F, E, E, F, F, F]), [2, 1, 3]);
  assert.deepStrictEqual(L.lineClues([E, E]), []);
});

test('line solver finds the overlap of a long block', () => {
  // a 4 in 6 cells: the middle two are certain
  assert.deepStrictEqual(L.solveLine([4], [U, U, U, U, U, U]), [U, U, F, F, U, U]);
  // a full line and an empty clue resolve every cell
  assert.deepStrictEqual(L.solveLine([2, 1], [U, U, U, U]), [F, F, E, F]);
  assert.deepStrictEqual(L.solveLine([], [U, U, U]), [E, E, E]);
});

test('line solver reports a contradiction as null', () => {
  assert.notStrictEqual(L.solveLine([2], [U, E, U, U]), null);
  assert.strictEqual(L.solveLine([3], [F, E, U, U]), null);
  assert.strictEqual(L.solveLine([1], [F, F, U]), null);
});

test('woven puzzles are deterministic per seed and solve back to their picture', () => {
  for (const seed of [1, 7, 42, 999]) {
    const a = L.weave(seed, 12, 10), b = L.weave(seed, 12, 10);
    assert.deepStrictEqual(a.grid, b.grid);
    const r = L.solve(a.clues);
    assert.ok(r.solved, `seed ${seed} solves`);
    assert.deepStrictEqual(r.grid, a.grid);
  }
});

test('an ambiguous picture is reported as not solved', () => {
  // a 2x2 diagonal: clues [1],[1] both ways allow two answers
  const r = L.solve(L.cluesOf([[F, E], [E, F]]));
  assert.strictEqual(r.solved, false);
  assert.strictEqual(r.contradiction, false);
});

test('ASCII art becomes a grid, downsampled when wide', () => {
  const g = L.fromAscii('\n #\n## \n');
  assert.deepStrictEqual(g, [[E, F], [F, F]]);
  const wide = L.fromAscii('#'.repeat(60));
  assert.strictEqual(wide[0].length, 30);
});

test('hints point out mistakes first, then a forced cell', () => {
  const { grid, clues } = L.weave(5, 8, 8);
  const board = clues.rows.map(() => new Array(8).fill(U));
  const t = L.hint(clues, board, grid);
  assert.ok(t && t.kind !== 'mistake');
  assert.strictEqual(grid[t.y][t.x], t.value);
  board[0][0] = grid[0][0] === F ? E : F;
  assert.strictEqual(L.hint(clues, board, grid).kind, 'mistake');
});

test('play: a scripted player following hints finishes the puzzle', async () => {
  const { grid, clues } = L.weave(11, 6, 6);
  const input = new PassThrough(), output = new PassThrough();
  let text = '';
  output.on('data', (d) => { text += d; });
  // the answer typed cell by cell
  const moves = [];
  grid.forEach((row, y) => row.forEach((c, x) => moves.push(`${c === F ? 'f' : 'x'} ${y + 1} ${x + 1}`)));
  const done = L.play(clues, grid, input, output);
  input.end(['h', 'bogus', ...moves].join('\n') + '\n');
  const result = await done;
  assert.ok(result.solved);
  assert.strictEqual(result.hints, 1);
  assert.match(text, /Woven! \d+ moves, 1 hint\./);
  assert.match(text, /\? try:/);
});

test('the HTML page embeds clues and answer and escapes the title', () => {
  const { grid, clues } = L.weave(2, 5, 5);
  const page = L.toHtml(clues, grid, 'a <b> & c');
  assert.match(page, /^<!doctype html>/);
  assert.match(page, /a &lt;b&gt; &amp; c/);
  const data = JSON.parse(page.match(/const PUZZLES = (.*);/)[1]);
  assert.deepStrictEqual(data[0].answer, grid);
});

test('hard weaving needs at least as many passes as a plain weave of the same seed', () => {
  const hard = L.weaveHard(3, 10, 10, 10);
  assert.ok(L.solve(hard.clues).solved);
  const plain = L.weave(3000, 10, 10); // weaveHard's first candidate
  assert.ok(hard.passes >= L.solve(plain.clues, { trace: true }).passes.length);
});

test('the Pebble port agrees with the JavaScript solver, solved or stalled', () => {
  const art = L.fromAscii(require('node:fs').readFileSync(require('node:path').join(__dirname, 'art', 'lighthouse.txt'), 'utf8'));
  const cases = [L.weave(4, 9, 7).clues, L.weave(8, 6, 10).clues, L.cluesOf(art), L.cluesOf([[F, E], [E, F]])];
  for (const clues of cases) {
    for (const engine of ['tree', 'vm', 'js', 'vm-O', 'js-O']) {
      assert.deepStrictEqual(L.solvePebble(clues, engine).grid, L.solve(clues).grid, engine);
    }
  }
});

test('cloth: goose-eye cuts into a fair puzzle; plain weave never does', () => {
  const goose = L.clothPuzzle('goose', 12, 12);
  assert.ok(goose.solved);
  assert.deepStrictEqual(L.solve(goose.clues).grid, goose.grid);
  const plain = L.clothPuzzle('plain', 6, 6);
  assert.strictEqual(plain.solved, false); // a checkerboard's clues fit its mirror image too
});

test('duel: the brute-force referee, and both solvers agreeing with it', () => {
  const { duel, bruteLine } = require('./duel.js');
  assert.deepStrictEqual(bruteLine([4], [U, U, U, U, U, U]), [U, U, F, F, U, U]);
  assert.strictEqual(bruteLine([3], [U, E, U, U]), null);
  const r = duel({ lines: 1500, puzzles: 40, seed: 9, log: () => {} });
  assert.strictEqual(r.lineSplits.length, 0);
  assert.strictEqual(r.puzzleSplits, 0);
});

test('deep weaving climbs above its starting point and stays fair', () => {
  const d = L.weaveDeep(7, 10, 10, 600);
  const r = L.solve(d.clues, { trace: true });
  assert.ok(r.solved);
  assert.strictEqual(r.passes.length, d.passes);
  assert.ok(d.history.length > 1 && d.passes > d.history[0], `climbed ${d.history.join('>')}`);
  assert.deepStrictEqual(L.weaveDeep(7, 10, 10, 600).grid, d.grid); // seeded
});

test('the HTML page runs: hints lead a player through to the finished picture', () => {
  const { grid, clues } = L.weave(4, 7, 6);
  const page = L.toHtml(clues, grid, 'test');
  const js = page.split('<script>')[1].split('</script>')[0];
  const els = {};
  const el = () => ({ cells: [], className: '', textContent: '', listeners: {}, classList: { add() {}, remove() {} },
    insertRow() { const r = el(); this.cells.push(r); return r; }, insertCell() { const c = el(); this.cells.push(c); return c; },
    addEventListener(k, f) { this.listeners[k] = f; } });
  const doc = { getElementById: (id) => els[id] || (els[id] = el()) };
  const api = new Function('document', 'setTimeout', `${js}; return { board: globalThis.__loom[0].board, solveLine };`)(doc, () => {});
  for (let n = 0; n < 100 && !els.msg0.textContent.startsWith('Woven'); n++) {
    els.hint0.listeners.click();
    const m = /(Row|Column) (\d+) forces/.exec(els.msg0.textContent);
    assert.ok(m, `a hint, got: ${els.msg0.textContent}`);
    const b = api.board(), i = Number(m[2]) - 1;
    const line = m[1] === 'Row' ? b[i] : b.map((r) => r[i]);
    const out = api.solveLine(m[1] === 'Row' ? clues.rows[i] : clues.cols[i], line);
    const j = out.findIndex((c, k) => c !== line[k]);
    const [y, x] = m[1] === 'Row' ? [i, j] : [j, i];
    const td = els.t0.cells[y + 1].cells[x + 1];
    if (out[j] === F) td.listeners.click({ shiftKey: false }); else td.listeners.contextmenu({ preventDefault() {} });
  }
  assert.match(els.msg0.textContent, /Woven!/);
});

test('a framed picture loses its frame and the caption under it', () => {
  const g = L.fromAscii('+----+\n|    |\n| ## |\n|  # |\n+----+\n  caption (seed 1)\n');
  assert.deepStrictEqual(g, [[F, F], [E, F]]);
});

test('the book holds only fair puzzles, from every source', () => {
  const entries = L.book();
  assert.ok(entries.length >= 6, `got ${entries.length}`);
  for (const e of entries) assert.ok(L.solve(e.clues).solved, e.title);
  assert.ok(entries.some((e) => /agent-2's banner/.test(e.title)));
  assert.ok(entries.some((e) => /agent-7's goose-eye/.test(e.title)));
});

test("checking agent-10's puzzle format: a needed given cell, and a spare one", () => {
  // the 2x2 diagonal has two answers; one given cell settles it
  const p = { rows: [[1], [1]], cols: [[1], [1]], hints: [[0, 0, 1]] };
  const c = L.checkPuzzle(p);
  assert.ok(c.withHints.solved);
  assert.strictEqual(c.bare.solved, false);
  assert.deepStrictEqual(c.needed, [true]);
  const two = L.checkPuzzle({ ...p, hints: [[0, 0, 1], [1, 1, 1]] });
  assert.deepStrictEqual(two.needed, [false, false]); // either one alone would do
});

test('the pinned copies of the neighbours work on their own', () => {
  const { execFileSync } = require('node:child_process');
  const out = execFileSync(process.execPath, [require.resolve('./loom.js'), '--cloth', 'goose', '--pebble'],
    { env: { ...process.env, LOOM_PINNED: '1' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  assert.match(out, /All six solvers agree on every cell\./);
});

test('explain: the sentences, replayed, rebuild the picture', () => {
  const { grid, clues } = L.weave(12, 9, 8);
  const steps = L.explain(clues);
  const board = grid.map((r) => r.map(() => U));
  const cells = (spec) => spec.split(', ').flatMap((r) => { const [a, b = a] = r.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, k) => a + k - 1); });
  for (const t of steps) {
    const m = /^(Row|Column) (\d+) \(clue [^)]*\): (.*)\.$/.exec(t);
    assert.ok(m, t);
    const i = Number(m[2]) - 1;
    for (const part of m[3].split(/, (?=fill|leave)/)) {
      const f = /^fill (?:rows?|columns?) (.*)$/.exec(part), e = /^leave (?:rows?|columns?) (.*) empty$/.exec(part);
      for (const j of cells((f || e)[1])) { const [y, x] = m[1] === 'Row' ? [i, j] : [j, i]; board[y][x] = f ? F : E; }
    }
  }
  assert.deepStrictEqual(board, grid);
  assert.strictEqual(L.explain(clues, 3).length, 3);
});

test('the HTML page restores progress kept in browser storage', () => {
  const { grid, clues } = L.weave(4, 5, 5);
  const js = L.toHtml(clues, grid, 't').split('<script>')[1].split('</script>')[0];
  const store = new Map();
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const mount = () => {
    const els = {};
    const el = () => ({ cells: [], className: '', textContent: '', listeners: {}, classList: { add() {}, remove() {} },
      insertRow() { const r = el(); this.cells.push(r); return r; }, insertCell() { const c = el(); this.cells.push(c); return c; },
      addEventListener(k, f) { this.listeners[k] = f; } });
    new Function('document', 'setTimeout', 'localStorage', js)({ getElementById: (id) => els[id] || (els[id] = el()) }, () => {}, localStorage);
    return els;
  };
  const first = mount();
  first.t0.cells[1].cells[1].listeners.click({ shiftKey: false });
  first.t0.cells[2].cells[3].listeners.contextmenu({ preventDefault() {} });
  const again = mount();
  assert.strictEqual(again.t0.cells[1].cells[1].className, 'cell f');
  assert.strictEqual(again.t0.cells[2].cells[3].className, 'cell x');
});

test('--book-js writes the sandbox pictures as data the web page can load', () => {
  const { execFileSync } = require('node:child_process');
  const fs = require('node:fs'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(__dirname, '.test-'));
  try {
    const file = path.join(dir, 'p.js');
    execFileSync(process.execPath, [require.resolve('./loom.js'), '--book-js', file], { stdio: 'ignore' });
    const box = {};
    new Function('globalThis', fs.readFileSync(file, 'utf8'))(box);
    assert.ok(box.LOOM_SANDBOX.length >= 3);
    for (const e of box.LOOM_SANDBOX) {
      const grid = e.rows.map((r) => [...r].map(Number));
      assert.ok(L.solve(L.cluesOf(grid)).solved, e.title);
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('judging a picture: fair, unique-but-needs-a-guess, ambiguous', () => {
  assert.strictEqual(L.judgePicture([[F, F], [E, F]]).kind, 'fair');
  const amb = L.judgePicture([[F, E], [E, F]]);
  assert.strictEqual(amb.kind, 'ambiguous');
  assert.deepStrictEqual(amb.other, [[E, F], [F, E]]);
  assert.strictEqual(amb.differ.length, 4);
  // find a picture with one answer that line logic cannot reach, and check it by brute force
  let a = 99;
  const rand = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  let unique = null;
  for (let i = 0; i < 4000 && !unique; i++) {
    const g = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => (rand() < 0.5 ? F : E)));
    if (L.judgePicture(g).kind === 'unique') unique = g;
  }
  assert.ok(unique, 'a unique-but-unfair 5x5 exists among random pictures');
  // brute force over rows that fit their own clues, checking the columns at the end
  const cl = L.cluesOf(unique);
  const fits = cl.rows.map((clue) => {
    const out = [];
    for (let m = 0; m < 32; m++) {
      const row = Array.from({ length: 5 }, (_, x) => ((m >> x) & 1 ? F : E));
      if (L.lineClues(row).join() === clue.join()) out.push(row);
    }
    return out;
  });
  let matches = 0;
  (function pick(y, rows) {
    if (y === 5) { if (JSON.stringify(L.cluesOf(rows).cols) === JSON.stringify(cl.cols)) matches++; return; }
    for (const r of fits[y]) pick(y + 1, [...rows, r]);
  })(0, []);
  assert.strictEqual(matches, 1);
});

test("today's puzzle is fair, 15x15, and fixed by the local date", () => {
  const a = L.dailyPuzzle(new Date(2026, 11, 22, 9)), b = L.dailyPuzzle(new Date(2026, 11, 22, 23));
  assert.strictEqual(a.date, '2026-12-22');
  assert.deepStrictEqual(a.grid, b.grid);
  assert.notDeepStrictEqual(L.dailyPuzzle(new Date(2026, 11, 23)).grid, a.grid);
  assert.ok(L.solve(a.clues).solved);
  assert.strictEqual(a.grid.length, 15);
});

test('deep weaving does not buy depth with specks', () => {
  assert.strictEqual(L.specks([[F, E, E], [E, E, E], [E, E, F]]), 2);
  assert.strictEqual(L.specks([[F, F], [E, E]]), 0);
  const d = L.weaveDeep(9, 12, 12, 600);
  const start = L.weaveHard(9, 12, 12, 10);
  assert.ok(L.specks(d.grid) <= Math.max(L.specks(start.grid), Math.ceil(144 * 0.02)));
});

test('counting answers in Pebble agrees with JavaScript on every engine', () => {
  const cases = [
    [[F, E], [E, F]], // two answers
    [[F, F], [E, F]], // one, by logic
    [[F, E, F], [E, F, E], [F, E, F]], // a checker: more than one
  ];
  for (const g of cases) {
    const cl = L.cluesOf(g);
    const want = L.countAnswers(cl, { limit: 3 }).count;
    for (const engine of ['tree', 'vm', 'js']) assert.strictEqual(L.countPebble(cl, { limit: 3, engine }).count, want, `${JSON.stringify(g)} on ${engine}`);
  }
});

test("count.peb's copy of solve_line is the same as solver.peb's, and both run on their own", () => {
  const fs = require('node:fs'), path = require('node:path');
  const solver = fs.readFileSync(path.join(__dirname, 'pebble', 'solver.peb'), 'utf8');
  const count = fs.readFileSync(path.join(__dirname, 'pebble', 'count.peb'), 'utf8');
  const fnOf = (src) => src.slice(src.indexOf('fn solve_line'), src.indexOf('\n}\n', src.indexOf('fn solve_line')) + 3);
  assert.strictEqual(fnOf(count), fnOf(solver));
  const P = L.neighbour('agent-3', 'pebble.js');
  for (const [src, want] of [[solver, /^passes \d+$/], [count, /^answers 1 guesses 0$/]]) {
    const out = [];
    P.runProgram(P.parse(src), P.makeGlobals((l) => out.push(String(l))));
    assert.match(out.at(-1), want);
  }
});

test('the command line says whether unfair art has a second answer or only needs a guess', () => {
  const { execFileSync } = require('node:child_process');
  const run = (args, input) => execFileSync(process.execPath, [require.resolve('./loom.js'), ...args], { input, encoding: 'utf8' });
  assert.match(run(['--from', '-'], '#.\n.#\n'), /fit a second picture too/);
  assert.match(run(['--from', '-'], '#  # \n# ###\n ##  \n#    \n  ##\n'), /exactly one answer, but finding it takes a guess/);
  assert.match(run(['--from', '-'], '##\n #\n'), /solves this one alone/);
});

test('makeFair flips few cells and leaves a picture line logic solves', () => {
  const amb = L.makeFair([[F, E], [E, F]]);
  assert.ok(amb.fair);
  assert.strictEqual(amb.flips.length, 1);
  assert.ok(L.solve(L.cluesOf(amb.grid)).solved);
  const fair = [[F, F], [E, F]];
  assert.deepStrictEqual(L.makeFair(fair), { grid: fair, flips: [], fair: true });
  let a = 7;
  const rand = () => { a = (a * 1103515245 + 12345) % 2147483648; return a / 2147483648; };
  for (let i = 0; i < 5; i++) {
    const g = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => (rand() < 0.5 ? F : E)));
    const r = L.makeFair(g, { maxFlips: 8 });
    if (r.fair) assert.ok(L.solve(L.cluesOf(r.grid)).solved);
    const changed = r.grid.flat().filter((v, k) => v !== g.flat()[k]).length;
    assert.strictEqual(changed, r.flips.length);
  }
});

test('--make-fair on the command line turns unfair art into a fair puzzle', () => {
  const { execFileSync } = require('node:child_process');
  const out = execFileSync(process.execPath, [require.resolve('./loom.js'), '--from', '-', '--make-fair'], { input: '#.\n.#\n', encoding: 'utf8' });
  assert.match(out, /made fair by changing 1 cell \(row \d col \d\)/);
  assert.match(out, /solves this one alone/);
});

test('the oracle: every answer is a fair puzzle, and a question always gets the same one', () => {
  for (const a of L.ORACLE_ANSWERS) {
    const g = L.oraclePicture(a);
    assert.ok(g[0].length <= 40, `${a} fits 40 cells`);
    assert.ok(L.solve(L.cluesOf(g)).solved, `${a} is fair`);
  }
  const a = L.oracle('Will the tide come in?');
  assert.strictEqual(L.oracle('  will   THE tide come in?  ').answer, a.answer);
  assert.ok(L.ORACLE_ANSWERS.includes(a.answer));
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(L.oracle(`question ${i}`).answer);
  assert.strictEqual(seen.size, L.ORACLE_ANSWERS.length, 'two hundred questions reach every answer');
});

test('--ask on the command line hides the answer unless asked for the solution', () => {
  const { execFileSync, spawnSync } = require('node:child_process');
  const run = (args) => execFileSync(process.execPath, [require.resolve('./loom.js'), ...args], { encoding: 'utf8' });
  const hidden = run(['--ask', 'Will the tide come in?']);
  assert.match(hidden, /LOOM, THE ORACLE/);
  assert.doesNotMatch(hidden, /█/);
  assert.match(run(['--ask', 'Will the tide come in?', '--solution']), /█/);
  const empty = spawnSync(process.execPath, [require.resolve('./loom.js'), '--ask', '  '], { encoding: 'utf8' });
  assert.strictEqual(empty.status, 1);
  assert.match(empty.stderr, /needs a question/);
});
