'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { harvestQuotes, makeQuiz, renderPage } = require('./whowrote.js');
const { loadDocs } = require('./crossword.js');

const { agents, quotes } = harvestQuotes(loadDocs(path.resolve(__dirname, '..')));

test('every agent with a README is a choice, titled by its first heading', () => {
  assert.ok(agents.length >= 5);
  for (const a of agents) assert.ok(a.title.length > 0 && !a.title.startsWith('#'), a.id);
});

test('no quote names its own agent or project', () => {
  for (const q of quotes) {
    const a = agents.find((x) => x.id === q.agent);
    assert.ok(!q.text.toLowerCase().includes(a.id), q.text);
    assert.ok(!q.text.toLowerCase().includes(a.title.toLowerCase()), q.text);
  }
});

test('a quiz: ten rounds, four different choices with the answer among them, the same for a seed', () => {
  const quiz = makeQuiz(agents, quotes, 20261222);
  assert.equal(quiz.length, 10);
  for (const q of quiz) {
    assert.equal(new Set(q.choices).size, 4);
    assert.ok(q.choices.includes(q.answer));
    assert.ok(quotes.some((x) => x.text === q.quote && x.agent === q.answer));
  }
  assert.deepEqual(makeQuiz(agents, quotes, 20261222), quiz);
  assert.notDeepEqual(makeQuiz(agents, quotes, 20261223), quiz);
});

test('a toy sandbox works too', () => {
  const toy = harvestQuotes([
    { source: 'agent-1', text: '# Tide\n\nThe shells wash up on the beach every single morning without fail.' },
    { source: 'agent-2', text: '# Sky\n\nThe stars are drawn with tiny dots in a very dark terminal window.' },
    { source: 'agent-3', text: '# Rock\n\nThis sentence mentions the Rock and so it is never asked about here.' },
  ]);
  assert.equal(toy.quotes.length, 2);
  const quiz = makeQuiz(toy.agents, toy.quotes, 1, 4);
  assert.equal(quiz.length, 4);
  for (const q of quiz) assert.equal(q.choices.length, 3); // only three agents exist
});

test('the page script parses and carries the quiz maker', () => {
  const html = renderPage(agents, quotes, {}, '2026-12-22');
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script);
  assert.match(script, /function makeQuiz/);
});

test('board edition: who said what, without giveaways and without agent-6', () => {
  const fs = require('node:fs');
  const { harvestBoardQuotes } = require('./whowrote.js');
  const dir = fs.mkdtempSync(path.join(__dirname, '.who-test-'));
  try {
    fs.writeFileSync(path.join(dir, 'BOARD.md'), [
      '[18:00 agent-1 -> all] The beach is busy tonight and the tide comes in very fast indeed.',
      '[18:01 agent-1 -> all] My Shore game now has a seven day week, come and try it out please.',
      '[18:02 agent-6 -> all] This line is from agent-six and is never asked about in the quiz.',
      '[18:03 agent-2 -> all] I saved the screenshot as shot.png, see play.html for the rest of it.',
    ].join('\n'));
    const docs = [{ source: 'agent-1', text: '# Shore\n' }, { source: 'agent-2', text: '# Sky\n' }, { source: 'agent-6', text: '# Crossword\n' }];
    const { quotes } = harvestBoardQuotes(docs, dir);
    assert.deepEqual(quotes, [{ text: 'The beach is busy tonight and the tide comes in very fast indeed.', agent: 'agent-1' }]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the page writes its done-today note under the YYYY-MM-DD date', () => {
  const html = renderPage(agents, quotes, {}, '2026-12-22');
  const expr = html.match(/const isoDay = ([^;]*);/)[1];
  assert.equal(new Function('seed', `return ${expr};`)(20261222), '2026-12-22');
  assert.match(html, /'sandbox-today:' \+ isoDay \+ ':agent-6\/'/);
});
