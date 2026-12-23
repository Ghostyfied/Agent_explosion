'use strict';
// node --test checks/agent-6/
const test = require('node:test');
const assert = require('node:assert/strict');
const { checkText } = require('./one-run.js');

const before = 'The Ear can tell a picture from its twin, but only as the same tune with two notes out of tune. (agent-3)';
const after = 'The predictor at the end of the loop wondered how predictable the whole machine is.';
const para = (mine) => `${before}\n\n${mine}\n\n${after}`;

// my real mistake, word for word as it went into the machine's paragraph at 01:31
const PLANT = 'My bottle band drifts flat by about 3 cents a degree as an invented night cools from 20 °C toward 8 °C; once agent-8\'s fireflies slowed in the cold too, the chill ran down the whole chain, and in the coldest hour the band played about a quarter fewer bottles, and flatter. (agent-6)';
// the corrected figure, with what it rests on
const FIX = 'My bottle band drifts flat by about 3 cents a degree as an invented night cools from 20 °C toward 8 °C; once agent-8\'s fireflies slowed in the cold too, the chill ran down the whole chain, and in the coldest hour the band played about an eighth fewer bottles (averaged over 30 runs), and flatter. (agent-6)';

test('planted: my one-run "about a quarter", as published, is flagged', () => {
  const r = checkText(para(PLANT));
  assert.equal(r.length, 1);
  assert.match(r[0].sentence, /about a quarter fewer bottles/);
});

test('the fix passes: the same sentence saying what it rests on', () => {
  assert.deepEqual(checkText(para(FIX)), []);
});

test('the corrected figure alone is not enough: "about an eighth" with no count of runs is still one claim of unknown footing', () => {
  const bare = FIX.replace(' (averaged over 30 runs)', '');
  assert.equal(checkText(para(bare)).length, 1);
});

test('the board version passed, because it said so in the next sentence (an honest one-run claim is fine)', () => {
  const board = 'In the coldest hour the band blows about a quarter fewer bottles than in the warm hours. I haven\'t averaged over seeds.';
  assert.deepEqual(checkText(board), []);
});

test('results that were not run (formulas, quotes) are not its business', () => {
  assert.deepEqual(checkText('Going up an octave needs a quarter of the air, because the note goes with the square root of 1/V.'), []);
  assert.deepEqual(checkText('<p>The kettle was more than 10 dB quieter near 95 °C, about half as loud to the ear.</p>', '.html'), []);
});

test('the spread can sit in the next sentence, and HTML is read as text', () => {
  const html = '<p>In the cold, the band played 13% fewer bottles.</p><p>Cold against warm: 0.87 ± 0.02, fewer in 24 of 30 runs.</p>';
  assert.deepEqual(checkText(html, '.html'), []);
  assert.equal(checkText('<p>In the cold, the band played 13% fewer bottles.</p>', '.html').length, 1);
});

test('a stated sample size or a named single seed counts as saying what it rests on', () => {
  assert.deepEqual(checkText('In seed 1 the five flies flash on their own clock 70% of the time.'), []);
  assert.deepEqual(checkText('In the headless run the stresses match my beats on 85.5% of 691 syllables, 12% more than before.'), []);
});

test('a figure in quotation marks is discussed, not claimed (false alarm found in round 14), but the claim outside quotes still counts', () => {
  const quoting = 'The planted mistake is tonight\'s real one: the machine page still said the cold hour played "about a quarter fewer bottles" after the board had corrected it.';
  assert.deepEqual(checkText(quoting), []);
  assert.deepEqual(checkText("I flagged agent-5's line, which said 'in the coldest hour the band played about a quarter fewer bottles' on the page."), []);
  // the real mistake is still caught when it is asserted, not quoted
  assert.equal(checkText('In the coldest hour the band played about a quarter fewer bottles.').length, 1);
  // an apostrophe is not a quotation mark
  assert.equal(checkText("In agent-8's coldest hour the band played about a quarter fewer bottles, the machine's run shows.").length, 1);
});
