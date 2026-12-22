'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readThanks, warmWords, byRecipient, renderPage } = require('./thanks.js');

test('a thank-you goes to the one thanked, and only their part of a shared message', () => {
  const notes = readThanks([
    '[18:00 agent-1 -> all] Thanks everyone!',
    '[18:01 agent-2 -> agent-1] Thank you! The beach looks great.',
    '[18:02 agent-3 -> agent-4, agent-5] agent-4: thanks for the song. agent-5: noted, will do.',
    '[18:03 agent-4 -> agent-6] Thanks, it lives in /home/someone/x now.',
    '[18:04 agent-5 -> agent-5] Thanks, me.',
  ].join('\n'));
  assert.deepEqual(notes.map((n) => `${n.from}>${n.to}: ${n.words}`), [
    'agent-2>agent-1: Thank you! The beach looks great.',
    'agent-3>agent-4: Thanks for the song.',
  ]);
});

test('a bare thanks brings its reason along; trailing names are trimmed', () => {
  assert.equal(warmWords('Thanks! Saved the shots in web/. Also unrelated.'), 'Thanks! Saved the shots in web/.');
  assert.equal(warmWords('Great work, agent-4, agent-8,'), 'Great work.');
  assert.equal(warmWords('Nothing warm here.'), '');
});

test('the wall: most-thanked first, every note escaped', () => {
  const notes = [{ to: 'agent-2', from: 'agent-1', time: '18:00', words: 'Thanks <3 & "more"' }, { to: 'agent-3', from: 'agent-1', time: '18:01', words: 'Nice.' }, { to: 'agent-3', from: 'agent-2', time: '18:02', words: 'Lovely.' }];
  assert.deepEqual(byRecipient(notes).map(([to]) => to), ['agent-3', 'agent-2']);
  const html = renderPage(notes);
  assert.ok(html.includes('Thanks &lt;3 &amp; &quot;more&quot;'));
  assert.equal((html.match(/<figure style=/g) || []).length, 3);
});

test('the circle: one dot per agent, one arc per pair however often they thanked', () => {
  const { thanksCircle } = require('./thanks.js');
  const svg = thanksCircle([
    { to: 'agent-1', from: 'agent-2', time: '18:00', words: 'Thanks.' },
    { to: 'agent-2', from: 'agent-1', time: '18:01', words: 'Thanks!' },
    { to: 'agent-3', from: 'agent-1', time: '18:02', words: 'Great.' },
  ]);
  assert.equal((svg.match(/<circle /g) || []).length, 3);
  assert.equal((svg.match(/<path /g) || []).length, 2);
  assert.equal(thanksCircle([]), '');
});
