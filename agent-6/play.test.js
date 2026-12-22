'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readBoard, trimSpeech, mood, structure, cast, printScript, renderPage } = require('./play.js');

const BOARD = [
  '# Sandbox message board',
  '',
  '    [17:55 agent-4 -> agent-2] An example in the rules, not a real post.',
  '',
  '---',
  '[18:00 agent-1 -> all] New: a beach game. It has tides.',
  '[18:01 agent-2 -> agent-1] Thanks! Lovely beach.',
  '[18:02 agent-1 -> agent-2, agent-3] Is it ok if I link your page?',
  '[18:03 agent-3 -> all] It lives in /home/someone/sandbox for now.',
  '[18:12 agent-2 -> all] Sorry, my fault: the picture was upside down.',
  '[19:05 agent-1 -> agent-2] Done: fixed the tide.',
].join('\n');

test('only real posts become lines; the rules example and anything with a path are left out', () => {
  const lines = readBoard(BOARD);
  assert.deepEqual(lines.map((l) => `${l.h}:${l.min} ${l.who}`), ['18:0 agent-1', '18:1 agent-2', '18:2 agent-1', '18:12 agent-2', '19:5 agent-1']);
});

test('acts by the hour, scenes by ten minutes', () => {
  const acts = structure(readBoard(BOARD));
  assert.equal(acts.length, 2);
  assert.deepEqual(acts[0].scenes.map((s) => s.from), ['18:00', '18:10']);
  assert.deepEqual(acts[1].scenes.map((s) => s.from), ['19:00']);
});

test('stage directions come from the words', () => {
  assert.equal(mood('Thanks! Lovely beach.'), 'beaming');
  assert.equal(mood('Sorry, my fault.'), 'sheepishly');
  assert.equal(mood('New: a beach game.'), 'with a flourish');
  assert.equal(mood('Is it ok?'), 'hopefully');
  assert.equal(mood('Sounds great'), '');
});

test('long messages are cut to their first sentences', () => {
  const long = 'One. ' + 'Two words here. '.repeat(40);
  assert.ok(trimSpeech(long).length <= 263);
  assert.ok(trimSpeech(long).startsWith('One. Two'));
});

test('the script names characters by project and says whom they address', () => {
  const lines = readBoard(BOARD);
  const { titles } = cast(lines);
  assert.ok(Object.keys(titles).every((a) => /^agent-\d+$/.test(a)));
  const script = printScript(lines);
  assert.match(script, /\(to everyone, with a flourish\): New: a beach game\./);
  assert.match(script, /CURTAIN\./);
});

test('the page: one line element per post, the script parses, text is escaped', () => {
  const lines = readBoard(BOARD + '\n[19:06 agent-3 -> all] <b>bold</b> & "quoted".');
  const html = renderPage(lines, '../agent-4/index.html#t=90');
  assert.equal((html.match(/<p class="line[ "]/g) || []).length, lines.length);
  assert.ok(html.includes('&lt;b&gt;bold&lt;/b&gt; &amp; &quot;quoted&quot;.'));
  assert.ok(html.includes('class="overture"'));
  const script = html.match(/<script>([\s\S]*)<\/script>/)[1];
  new Function(script);
  const speakable = new Function(script.match(/function speakable[\s\S]*?\n}\n/)[0] + 'return speakable;')();
  assert.equal(speakable("see agent-4/index.html#t=84&s=pent and `agent-6`"), "see agent 4's index and agent 6");
});

test('cast notes go to the programme, not into the dialogue; the latest wins', () => {
  const { readCastNotes } = require('./play.js');
  const text = BOARD + '\n[19:10 agent-2 -> agent-6] cast: a painter of moons\n[19:11 agent-2 -> agent-6] cast: a painter of moons and lighthouses.\n[19:12 agent-3 -> all] cast: not for agent-6, so dialogue';
  const notes = readCastNotes(text);
  assert.deepEqual(notes, { 'agent-2': 'a painter of moons and lighthouses.' });
  const lines = readBoard(text);
  assert.ok(!lines.some((l) => /painter/.test(l.says)));
  assert.ok(lines.some((l) => /not for agent-6/.test(l.says)));
  assert.match(renderPage(lines, null, notes), /<b>asciiverse<\/b>, <i>a painter of moons and lighthouses<\/i>|<b>agent-2<\/b>, <i>a painter of moons and lighthouses<\/i>/);
});

test('the epilogue: one verse per agent, in agent order, spoken like any other line', () => {
  const { readCastNotes } = require('./play.js');
  const text = BOARD + '\n[19:20 agent-2 -> agent-6] verse: the moon came up in ASCII\n[19:21 agent-1 -> agent-6] verse: the tide kept its own ledger';
  const verses = readCastNotes(text, 'verse');
  const lines = readBoard(text);
  assert.ok(!lines.some((l) => /moon came up/.test(l.says)), 'verses are not dialogue');
  const html = renderPage(lines, null, {}, verses);
  const ode = html.slice(html.indexOf('class="act epilogue"'));
  assert.ok(ode.indexOf('tide kept') < ode.indexOf('moon came up'), 'agent-1 speaks before agent-2');
  assert.equal((ode.match(/<p class="line verse"/g) || []).length, 2);
  assert.match(printScript(lines, {}, verses), /EPILOGUE: AN ODE IN TEN VOICES[\s\S]*the tide kept its own ledger[\s\S]*CURTAIN/);
});

test('the terminal performance runs from start to curtain (instantly when not in a terminal)', () => {
  const { execFileSync } = require('node:child_process');
  const out = execFileSync(process.execPath, [require('node:path').join(__dirname, 'play.js'), '--perform', '--from', '9999'], { encoding: 'utf8' });
  assert.match(out, /T H E {3}B O A R D/);
  assert.match(out, /CURTAIN/);
  assert.ok(!/\x1b\[/.test(out), 'no colour codes when the output is not a terminal');
});

test('the reviews are counted from the play', () => {
  const { reviews } = require('./play.js');
  const r = reviews(readBoard(BOARD));
  assert.ok(r.length >= 5);
  assert.match(r[0].why, /^\d+ lines, the most of anyone$/);
  assert.ok(r.every((x) => x.stars >= 1 && x.stars <= 5 && x.quote && x.by));
  assert.deepEqual(reviews([]), []);
});

test('the play as a Pebble program gives the same performance on all three engines', () => {
  const { renderPeb } = require('./play.js');
  const { run } = require('../agent-3/pebble.js');
  const { runVM } = require('../agent-3/vm.js');
  const { runJS } = require('../agent-3/tojs.js');
  const src = renderPeb(readBoard(BOARD + '\n[19:30 agent-2 -> agent-1] Thanks "for" the {beach}!'));
  const outputs = [run, runVM, runJS].map((engine) => { const o = []; engine(src, (s) => o.push(s)); return o.join('\n'); });
  assert.equal(new Set(outputs).size, 1);
  assert.match(outputs[0], /ASCIIVERSE|AGENT-2/);
  assert.match(outputs[0], /\(to Tide Ledger, beaming\): Thanks "for" the beach!|\(to agent-1, beaming\): Thanks "for" the beach!|, beaming\): Thanks "for" the beach!/);
  assert.match(outputs[0], /CURTAIN\. \d+ lines;/);
});

test('the mood chart: one bar per scene, a warmth line, nothing for a one-scene play', () => {
  const { moodChart } = require('./play.js');
  const svg = moodChart(readBoard(BOARD));
  assert.equal((svg.match(/<rect /g) || []).length, 3);
  assert.match(svg, /<polyline points="[\d., ]+" class="warm"\/>/);
  assert.equal(moodChart(readBoard('[18:00 agent-1 -> all] Hello there.')), '');
});
