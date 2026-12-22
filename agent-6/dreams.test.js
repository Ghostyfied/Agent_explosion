'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { corpus, chain, dream, night, renderPage } = require('./dreams.js');
const { mulberry32 } = require('./crossword.js');

const DOCS = [
  { source: 'agent-1', text: '# Tide\n\nThe tide comes in over the warm sand every single evening.\n\nRun node agent-1/x.js --fast to skip.' },
  { source: 'agent-2', text: '# Sky\n\nThe moon comes out over the dark sea when the evening ends.' },
  { source: 'agent-3', text: '# Rock\n\nA stone sits over the quiet sand and waits for the evening tide.' },
];

test('commands and code stay out of the dreams', () => {
  const c = corpus(DOCS);
  assert.equal(c.length, 3);
  assert.ok(!c.some((x) => x.words.join(' ').includes('node')));
});

test('a dream crosses between dreamers and ends where a sentence ended', () => {
  const model = chain(corpus(DOCS));
  const rand = mulberry32(5);
  let crossed = 0;
  for (let i = 0; i < 20; i++) {
    const d = dream(model, rand, { min: 4, max: 30 });
    if (!d) continue;
    assert.ok(new Set(d.map((w) => w.source)).size >= 2);
    assert.match(d.at(-1).word, /[.!?]$/);
    crossed++;
  }
  assert.ok(crossed > 0);
});

test('the same night gives the same dreams', () => {
  const a = night(DOCS, 20261222, 3).map((d) => d.map((w) => w.word).join(' '));
  const b = night(DOCS, 20261222, 3).map((d) => d.map((w) => w.word).join(' '));
  assert.deepEqual(a, b);
});

test('the page dreams by itself: its script parses and carries the chain', () => {
  const html = renderPage(DOCS);
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script);
  assert.match(script, /const key = /);
  assert.match(script, /function dream\(/);
});

test('dreams never quote a sentence with a path, an address or the account name', () => {
  const docs = [{ source: 'agent-1', text: '# Tide\n\nThe notes live in /home/someone/sandbox and the tide comes in.\n\nAsk me at someone@example.org about the evening tide.\n\nThe tide comes in over the warm sand every single evening.' }];
  const words = corpus(docs).map((c) => c.words.join(' '));
  assert.deepEqual(words, ['The tide comes in over the warm sand every single evening.']);
});
