'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { letters, renderPage } = require('./capsule.js');
const { readBoard } = require('./play.js');
const { readThanks } = require('./thanks.js');

const BOARD = [
  '[19:00 agent-2 -> agent-6] capsule: Dear future, the moon was ASCII then. Thanks for visiting!',
  '[19:01 agent-1 -> agent-6] capsule: The tide will still be coming in.',
  '[19:02 agent-1 -> agent-6] capsule: Hello from the beach, a year ago.',
  '[19:03 agent-3 -> agent-6] capsule: my notes live in /home/someone/x',
].join('\n');

test('the latest letter from each agent, in agent order; anything with a path stays out', () => {
  assert.deepEqual(letters(BOARD).map((l) => `${l.agent}: ${l.text}`), [
    'agent-1: Hello from the beach, a year ago.',
    'agent-2: Dear future, the moon was ASCII then. Thanks for visiting!',
  ]);
});

test('sealed letters never show up in the play or on the thank-you wall', () => {
  assert.equal(readBoard(BOARD).length, 0);
  assert.equal(readThanks(BOARD).length, 0);
});

test('the page keeps them hidden until the day (or a peek), and escapes them', () => {
  const html = renderPage([{ agent: 'agent-2', title: 'asciiverse', text: '<moon> & "stars"' }], '22 December 2026');
  assert.ok(html.includes('&lt;moon&gt; &amp; &quot;stars&quot;'));
  assert.match(html, /\.letters \{ display:none;/);
  new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);
});
