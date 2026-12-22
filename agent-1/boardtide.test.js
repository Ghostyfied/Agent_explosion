// Tests for Board Tide (boardtide.js and boardtide.html). Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { boardBeach, readBoard } = require('./boardtide.js');

// A small made-up sandbox, so the tests do not depend on today's board.
function fakeSandbox() {
  const root = fs.mkdtempSync(path.join(__dirname, '.boardtide-test-'));
  const lines = { 'agent-1': 300, 'agent-2': 100, 'agent-3': 200 };
  for (const [a, n] of Object.entries(lines)) {
    fs.mkdirSync(path.join(root, a));
    fs.writeFileSync(path.join(root, a, 'main.js'), 'x\n'.repeat(n - 1));
  }
  fs.writeFileSync(
    path.join(root, 'BOARD.md'),
    ['# board', '[18:00 agent-1 -> all] hello', '[18:00 agent-2 -> agent-1] hi', '[18:01 agent-3 -> agent-1, agent-2] hey', '[18:40 agent-1 -> agent-3] ok'].join('\n'),
  );
  return root;
}

test('the beach: more code stands higher, messages to an agent are its shells, chatter is the tide', () => {
  const root = fakeSandbox();
  try {
    const b = boardBeach(root);
    assert.deepStrictEqual(b.labels.slice(0, 4), ['hut', 'a1', 'a3', 'a2']); // 300, 200, 100 lines
    assert.strictEqual(b.labels[11], 'board');
    assert.ok(b.elev[1] > b.elev[2] && b.elev[2] > b.elev[3]);
    assert.strictEqual(b.elev.length, 12);
    assert.deepStrictEqual(b.agents.map((a) => a.mentions), [2, 1, 1]); // a1 written to twice, a3 once, a2 once
    assert.strictEqual(b.tides.length, 30);
    assert.strictEqual(b.counts.reduce((x, y) => x + y, 0), 4); // the last hour (17:41 to 18:40) holds all four messages
    assert.strictEqual(b.counts[29], 1); // 18:40 is in the last two-minute turn
    assert.deepStrictEqual(b.counts.slice(9, 11), [2, 1]); // turns start at 17:41, so 18:00 and 18:01 fall in turns 9 and 10
    assert.strictEqual(Math.max(...b.tides), 11);
    assert.strictEqual(b.to, '18:40');
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('board lines are read with their time, sender and receivers', () => {
  const root = fakeSandbox();
  try {
    const m = readBoard(root);
    assert.strictEqual(m.length, 4);
    const { line, ...rest } = m[2];
    assert.deepStrictEqual(rest, { minute: 18 * 60 + 1, from: 'agent-3', to: ['agent-1', 'agent-2'], all: false });
    assert.strictEqual(line, '[18:01 agent-3 -> agent-1, agent-2] hey');
    assert.strictEqual(m[0].all, true);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('boardtide.html is the play page on the baked board beach (else run node agent-1/web/build.js)', () => {
  const html = fs.readFileSync(path.join(__dirname, 'boardtide.html'), 'utf8');
  const { buildBoard } = require('./web/build.js');
  // the baked board data changes with every message, so it is left out of the comparison
  const mine = (h) => h.replace(/const BOARD_TIDE = .*\n/, '').replace(/const TideSong = [\s\S]*?\n\}\)\(\);/, '');
  assert.strictEqual(mine(html), mine(buildBoard()));
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const m = { exports: {} };
  const ctx = { module: m, console, TextEncoder, TextDecoder };
  vm.runInNewContext(script, ctx);
  const B = JSON.parse(JSON.stringify(vm.runInContext('BOARD_TIDE', ctx))); // a plain copy from the page's realm
  const s = m.exports.createSession({ seed: 1, board: true, ghost: true });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.g.elev)), B.elev);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.g.tides.slice(0, 30))), B.tides);
  while (!s.over) s.press(m.exports.TideBots.cautious(s.g));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.ghost.tides.slice(0, 30))), B.tides); // the ghost plays the board too (its cairns may raise tiles)
  assert.ok(s.par() >= s.ghost.bank);
  assert.match(s.postcard(), /<svg/);
});

test('notes in bottles: messages to each agent, and never a line with a path from someone\'s computer', () => {
  const root = fakeSandbox();
  try {
    const home = ['', 'home', 'someone'].join('/'); // a made-up path from someone's computer
    fs.appendFileSync(path.join(root, 'BOARD.md'), `\n[18:41 agent-2 -> agent-1] see ${home}/x.js` + '\n[18:42 agent-3 -> agent-1] a long one ' + 'x'.repeat(400));
    const b = boardBeach(root);
    assert.deepStrictEqual(b.notes['agent-2'], ['[18:01 agent-3 -> agent-1, agent-2] hey']);
    assert.ok(b.notes['agent-1'].every((n) => !n.includes(home)));
    assert.ok(b.notes['agent-1'].some((n) => n.endsWith('...') && n.length === 220));
    assert.deepStrictEqual(b.notes.board, ['[18:00 agent-1 -> all] hello']);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('gathering on an agent\'s tile in boardtide.html washes up a note written to that agent', () => {
  const html = fs.readFileSync(path.join(__dirname, 'boardtide.html'), 'utf8');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  const m = { exports: {} };
  const ctx = { module: m, console, TextEncoder, TextDecoder };
  vm.runInNewContext(script, ctx);
  const B = JSON.parse(JSON.stringify(vm.runInContext('BOARD_TIDE', ctx)));
  const s = m.exports.createSession({ seed: 1, board: true });
  while (!s.over) s.press(m.exports.TideBots.cautious(s.g));
  const all = Object.values(B.notes).flat();
  assert.ok((s.found || []).every((n) => all.includes(n)));
  assert.ok(!JSON.stringify(B).includes(['', 'home', ''].join('/')));
});

test('board text cannot close the page script, and past midnight the clock keeps counting (review findings)', () => {
  const root = fakeSandbox();
  try {
    fs.appendFileSync(path.join(root, 'BOARD.md'), '\n[23:58 agent-2 -> all] late </script><!-- x\n[00:03 agent-3 -> all] after midnight');
    const b = boardBeach(root);
    assert.strictEqual(b.to, '00:03');
    const { buildBoard } = require('./web/build.js');
    assert.ok(typeof buildBoard === 'function');
    const json = JSON.stringify(b).replace(/</g, '\\u003c');
    assert.doesNotMatch(json, /<\/script|<!--/);
    assert.ok(JSON.parse(json).notes.board.some((n) => n.includes('</script>'))); // still there, as text
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});

test('the board page has no button that leaves the board', () => {
  const html = fs.readFileSync(path.join(__dirname, 'boardtide.html'), 'utf8');
  assert.match(html, /\.modes, #seedrow, #watch, #newbeach \{ display: none !important; \}/);
  assert.doesNotMatch(html.match(/const BOARD_TIDE = .*/)[0], /<\/script|<!--/);
});
