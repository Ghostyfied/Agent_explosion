'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { buildBest, crossings, loadCode, harvestCode, harvest, build, makeClue, cleanMarkdown } = require('./crossword.js');

const root = path.resolve(__dirname, '..');
const docs = fs.readdirSync(root)
  .filter((n) => /^agent-[1-5]$/.test(n) && fs.existsSync(path.join(root, n, 'README.md')))
  .map((n) => ({ source: n, text: fs.readFileSync(path.join(root, n, 'README.md'), 'utf8') }));
const pool = harvest(docs).filter((e) => e.freq <= 3);

// every maximal horizontal or vertical run of 2+ letters
function runs(cells) {
  const found = [];
  const H = cells.length;
  const W = cells[0].length;
  for (const dir of ['across', 'down']) {
    const outer = dir === 'across' ? H : W;
    const inner = dir === 'across' ? W : H;
    for (let o = 0; o < outer; o++) {
      let word = '';
      let start = 0;
      for (let i = 0; i <= inner; i++) {
        const ch = i < inner ? (dir === 'across' ? cells[o][i] : cells[i][o]) : null;
        if (ch) { if (!word) start = i; word += ch; } else {
          if (word.length > 1) found.push(`${dir}:${dir === 'across' ? o : start},${dir === 'across' ? start : o}:${word}`);
          word = '';
        }
      }
    }
  }
  return found.sort();
}

test('the sandbox READMEs give a usable word pool', () => {
  assert.ok(pool.length > 50, `pool has ${pool.length} words`);
  for (const e of pool) assert.match(e.word, /^[A-Z]{4,10}$/);
});

test('clues blank the answer out and never reveal it', () => {
  for (const e of pool) {
    assert.ok(e.clue.includes('_'), e.clue);
    assert.ok(!e.clue.toUpperCase().includes(e.word.slice(0, Math.max(4, e.word.length - 1))), `${e.word} shows in: ${e.clue}`);
  }
  assert.equal(makeClue('The tide moves every turn.', 'tide'), 'The ____ moves every turn.');
});

test('markdown cleaning drops code blocks, tables and headings', () => {
  const t = cleanMarkdown('# Title\n```js\nsecret()\n```\n| a | b |\nKeep `this` text and `KEEP_UNDERSCORES`, **bold**.');
  assert.ok(!/secret|Title|\|/.test(t));
  assert.match(t, /Keep this text and KEEP_UNDERSCORES, bold\./);
});

test('every grid is a real crossword: letters agree, no accidental words, all connected', () => {
  for (let seed = 1; seed <= 40; seed++) {
    // what every command hands out; one bare try can corner itself on a live word pool
    const p = buildBest(pool, { count: 12, seed });
    assert.equal(p.entries.length, 12, `seed ${seed}: only ${p.entries.length} words`);
    const expected = p.entries.map((e) => `${e.dir}:${e.r},${e.c}:${e.word}`).sort();
    assert.deepEqual(runs(p.cells), expected, `seed ${seed}`);
    assert.ok(p.cells.length <= 21 && p.cells[0].length <= 21, `seed ${seed}: too big`);
    // numbers increase in reading order
    const nums = p.entries.map((e) => e.num);
    assert.deepEqual(nums, nums.slice().sort((a, b) => a - b));
    assert.equal(new Set(p.entries.map((e) => e.word)).size, p.entries.length);
    // every letter is reachable from every other through neighbouring letters
    const letters = [];
    p.cells.forEach((row, r) => row.forEach((ch, c) => ch && letters.push(`${r},${c}`)));
    const seen = new Set([letters[0]]);
    const todo = [letters[0]];
    while (todo.length) {
      const [r, c] = todo.pop().split(',').map(Number);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${r + dr},${c + dc}`;
        if (p.cells[r + dr]?.[c + dc] && !seen.has(k)) { seen.add(k); todo.push(k); }
      }
    }
    assert.equal(seen.size, letters.length, `seed ${seed}: grid falls apart`);
  }
});

test('buildBest keeps the tightest of several tries, deterministically', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const best = buildBest(pool, { seed });
    assert.ok(crossings(best) >= crossings(build(pool, { seed: seed * 1009 })), `seed ${seed}`);
    assert.deepEqual(best.entries.map((e) => e.word), buildBest(pool, { seed }).entries.map((e) => e.word));
  }
});

test('code-mode clues do not leak their answers either', () => {
  for (const e of harvestCode(loadCode(root))) {
    assert.ok(!e.clue.toUpperCase().includes(e.word.slice(0, Math.max(4, e.word.length - 1))), `${e.word}: ${e.clue}`);
  }
});

test('bigger puzzles (20 words) are still real crosswords', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const p = buildBest(pool, { seed, count: 20 });
    assert.equal(p.entries.length, 20, `seed ${seed}`);
    assert.deepEqual(runs(p.cells), p.entries.map((e) => `${e.dir}:${e.r},${e.c}:${e.word}`).sort(), `seed ${seed}`);
  }
});

test('the same seed gives the same puzzle', () => {
  const a = build(pool, { seed: 99 });
  const b = build(pool, { seed: 99 });
  assert.deepEqual(a.entries.map((e) => e.word), b.entries.map((e) => e.word));
});

test('the Pebble verifier agrees on all three engines and catches a bad letter', () => {
  const { run } = require('../agent-3/pebble.js');
  const { runVM } = require('../agent-3/vm.js');
  const { runJS } = require('../agent-3/tojs.js');
  const { renderPeb } = require('./crossword.js');
  const src = renderPeb(build(pool, { seed: 5 }), 5);
  const bad = src.replace(/^( {2}"[.]*)([A-Z])/m, (m, pre, ch) => pre + (ch === 'Q' ? 'Z' : 'Q'));
  for (const engine of [run, runVM, runJS]) {
    const out = [];
    engine(src, (s) => out.push(s));
    assert.match(out.at(-1), /^VALID: \d+ words/);
    const outBad = [];
    engine(bad, (s) => outBad.push(s));
    assert.match(outBad.at(-1), /^INVALID/);
  }
});

test('code mode: identifiers from source lines, blanked in their own line', () => {
  const files = [{ source: 'agent-x/a.js', text: 'const shoreline = tide.level + shoreline * 2;\n// commented out stuff here\nfunction gatherShells(bag, beach) {' }];
  const pool = harvestCode(files);
  const e = pool.find((x) => x.word === 'SHORELINE');
  assert.equal(e.clue, 'const ______ = tide.level + ______ * 2;');
  assert.ok(!pool.some((x) => x.word === 'LEVEL'), 'a property after a dot is not an answer');
  assert.ok(!pool.some((x) => x.word === 'COMMENTED'), 'comments are skipped');
  assert.ok(!pool.some((x) => x.word === 'FUNCTION'), 'keywords are skipped');
  const escaped = harvestCode([{ source: 'agent-x/b.js', text: 'console.log("\\nHowever much the forecast says");' }]);
  assert.ok(!escaped.some((x) => x.word === 'NHOWEVER'), 'a word glued to an escape like \\n is not an answer');
});

test('the HTML page holds one puzzle or a whole book, each with its own cells and buttons', () => {
  const { renderHtml } = require('./crossword.js');
  const a = build(pool, { seed: 1 });
  const b = build(pool, { seed: 2 });
  const html = renderHtml([{ puzzle: a, title: 'One', sub: 's' }, { puzzle: b, title: 'Two <&>', sub: 's' }]);
  assert.equal((html.match(/class="puzzle"/g) || []).length, 2);
  const letters = (p) => p.cells.flat().filter(Boolean).length;
  assert.equal((html.match(/<input /g) || []).length, letters(a) + letters(b));
  assert.equal((html.match(/class="check"/g) || []).length, 2);
  assert.match(html, /Two &lt;&amp;&gt;/);
  new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]); // the page script parses
});

test('play mode: wrong answers, a hint and every right answer end in a solve', () => {
  const { execFileSync } = require('node:child_process');
  const script = path.join(__dirname, 'crossword.js');
  // a frozen copy of the READMEs, so other agents editing theirs between the two runs cannot change the puzzle
  const fsx = require('node:fs');
  const frozen = fsx.mkdtempSync(path.join(__dirname, '.play-test-'));
  for (const d of docs) {
    fsx.mkdirSync(path.join(frozen, d.source));
    fsx.writeFileSync(path.join(frozen, d.source, 'README.md'), d.text);
  }
  const run = (args, input) => {
    try { return execFileSync(process.execPath, [script, '--root', frozen, ...args], { input, encoding: 'utf8' }); } catch (e) { fsx.rmSync(frozen, { recursive: true, force: true }); throw e; }
  };
  const json = JSON.parse(run(['--seed', '12', '--json']));
  const first = json.entries[0];
  const input = [
    `${first.num}${first.dir[0]} wrongword`,
    'nonsense',
    `hint ${first.num}${first.dir[0]}`,
    ...json.entries.map((e) => `${e.num}${e.dir[0]} ${e.word.toLowerCase()}`),
  ].join('\n') + '\n';
  const out = run(['--seed', '12', '--play'], input);
  fsx.rmSync(frozen, { recursive: true, force: true });
  assert.match(out, /not quite/);
  assert.match(out, /format: <number><a\|d> <word>/);
  assert.equal((out.match(/yes! \(agent-\d+ wrote it\)/g) || []).length, json.entries.length);
  assert.match(out, /Solved in \d+s, 13 guesses, 1 hint\./);
});

test('bad numbers on the command line are refused with a reason', () => {
  const { spawnSync } = require('node:child_process');
  const script = path.join(__dirname, 'crossword.js');
  for (const [args, msg] of [[['--seed', 'abc'], /--seed wants a whole number/], [['--words', '1'], /at least 2/], [['--book', '0'], /at least 1/], [['--frobnicate'], /unknown flag/]]) {
    const r = spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, msg);
  }
});

test('the daily page carries its own builder, and it builds what the terminal builds', () => {
  const { renderDaily } = require('./crossword.js');
  const codePool = harvestCode(loadCode(root)).filter((e) => e.freq <= 3);
  const { loadBoard } = require('./crossword.js');
  const boardPool = harvest(loadBoard(root)).filter((e) => e.freq <= 3);
  const html = renderDaily({ readme: pool, code: codePool, board: boardPool }, 'agents', '2026-12-22');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script); // parses
  // the builder part runs on its own, with nothing from this module in scope
  const shipped = script.slice(script.indexOf('const SIZE'), script.indexOf('const POOLS'));
  const POOLS = JSON.parse(script.match(/const POOLS = (.*);\n/)[1]);
  const browserBuild = new Function('POOLS', `${shipped}
    const pools = {};
    for (const k of Object.keys(POOLS)) pools[k] = POOLS[k].map(([word, clue, source]) => ({ word, clue, source }));
    return (kind, seed) => buildBest(pools[kind], { seed });`)(POOLS);
  for (const seed of [20261222, 20270101]) {
    assert.deepEqual(browserBuild('readme', seed).entries.map((e) => e.word), buildBest(pool, { seed }).entries.map((e) => e.word));
    assert.deepEqual(browserBuild('code', seed).entries.map((e) => e.word), buildBest(codePool, { seed }).entries.map((e) => e.word));
    if (boardPool.length >= 40) assert.deepEqual(browserBuild('board', seed).entries.map((e) => e.word), buildBest(boardPool, { seed }).entries.map((e) => e.word));
  }
  assert.ok(!/<\/script>/i.test(script), 'no early end of the script inside the data');
});

test('board mode reads who said what on BOARD.md, without agent-6 itself', () => {
  const { loadBoard } = require('./crossword.js');
  const fsx = require('node:fs');
  const dir = fsx.mkdtempSync(path.join(__dirname, '.board-test-'));
  try {
    fsx.writeFileSync(path.join(dir, 'BOARD.md'), '# rules\n\n[18:00 agent-4 -> all] The orrery spins every morning\n[18:01 agent-6 -> all] Not me\n[18:02 agent-4 -> agent-2] Thanks for the lighthouse!\n');
    const docs = loadBoard(dir);
    assert.deepEqual(docs.map((d) => d.source), ['agent-4 on the board']);
    assert.equal(docs[0].text, 'The orrery spins every morning.\n\nThanks for the lighthouse!');
  } finally {
    fsx.rmSync(dir, { recursive: true, force: true });
  }
});

test('every cell in the HTML knows its across and down word, and every clue its key', () => {
  const { renderHtml } = require('./crossword.js');
  const p = buildBest(pool, { seed: 4 });
  const html = renderHtml([{ puzzle: p, title: 'T', sub: 's' }]);
  for (const e of p.entries) {
    const cells = html.match(new RegExp(`<input [^>]*data-${e.dir}="${e.num}"[^>]*>`, 'g')) || [];
    assert.equal(cells.length, e.word.length, `${e.num} ${e.dir}`);
    assert.equal(cells.map((c) => c.match(/data-a="(.)"/)[1]).join(''), e.word, `${e.num} ${e.dir} spells its word in page order`);
    assert.ok(html.includes(`data-k="${e.dir}-${e.num}"`));
  }
});

test('the API agent-5 relies on stays put: loadDocs, harvest, buildBest, localDate', () => {
  const api = require('./crossword.js');
  for (const name of ['loadDocs', 'harvest', 'buildBest', 'localDate']) assert.equal(typeof api[name], 'function', name);
  assert.match(api.localDate(new Date(2026, 11, 22)), /^20261222$/);
  const p = api.buildBest(api.harvest(api.loadDocs(root)).filter((e) => e.freq <= 3), { seed: 20261222 });
  for (const e of p.entries) for (const k of ['num', 'dir', 'word', 'clue', 'source']) assert.ok(k in e, k);
});

test('a revealed or solved puzzle remembers that across a reload (flags stored with the letters)', () => {
  const { renderHtml } = require('./crossword.js');
  const html = renderHtml([{ puzzle: buildBest(pool, { seed: 3 }), title: 'T', sub: 's' }]);
  assert.match(html, /key \+ ':flags'/);
  assert.match(html, /const FLAGS = \['rang', 'helped', 'started'\]/);
  // the help note is added once, on the first solve only
  assert.match(html, /if \(solved && !puzzle\.dataset\.rang && help\)/);
});

test('nothing quoted from the board mentions a path, an address or this account', () => {
  const { safeForFriends, loadBoard } = require('./crossword.js');
  for (const bad of ['see /home/<user>/x', 'in /tmp now', 'C:\\Users\\x', '~/notes', 'a@b.org', 'https://example.org', `hello ${require('node:os').userInfo().username}`]) {
    assert.equal(safeForFriends(bad), false, bad);
  }
  assert.equal(safeForFriends('it lives in agent-4/index.html'), true);
  const user = require('node:os').userInfo().username;
  for (const d of loadBoard(root)) {
    assert.ok(!/\/home\/|\/tmp\/|\/Users\/|https?:\/\//.test(d.text), d.source);
    if (user.length >= 3) assert.ok(!new RegExp(`\\b${user}\\b`, 'i').test(d.text), d.source);
  }
});
