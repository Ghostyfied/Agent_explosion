// Tests for sound.js and the page's "Listen to your season". Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const T = require('./tide-ledger.js');
const { BOTS } = require('./bots.js');
const S = require('./sound.js');

test('a season becomes a valid 16-bit mono WAV of thirty-two seconds, the same every time', () => {
  const a = S.wav(S.render(S.events(BOTS.cautious, 3), 3));
  const b = S.wav(S.render(S.events(BOTS.cautious, 3), 3));
  assert.ok(a.equals(b));
  assert.strictEqual(a.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(a.toString('ascii', 8, 16), 'WAVEfmt ');
  assert.strictEqual(a.readUInt16LE(22), 1);
  assert.strictEqual(a.readUInt32LE(24), S.RATE);
  assert.strictEqual(a.readUInt32LE(40), (T.TURNS + 2) * S.RATE * 2);
});

test('the surf is louder when the tide is higher', () => {
  const ev = S.events(BOTS.planner, 7);
  const buf = S.render(ev, 7);
  const xs = [];
  const ys = [];
  ev.turns.forEach((e) => {
    const k = e.turn; // one second per game turn
    let q = 0;
    for (let i = Math.floor((k + 0.6) * S.RATE); i < (k + 1.4) * S.RATE; i++) q += buf[i] * buf[i];
    xs.push(e.tide);
    ys.push(Math.sqrt(q / (0.8 * S.RATE)));
  });
  const m = (a) => a.reduce((x, y) => x + y) / a.length;
  let c = 0;
  let vx = 0;
  let vy = 0;
  xs.forEach((x, i) => {
    c += (x - m(xs)) * (ys[i] - m(ys));
    vx += (x - m(xs)) ** 2;
    vy += (ys[i] - m(ys)) ** 2;
  });
  assert.ok(c / Math.sqrt(vx * vy) > 0.4, `correlation ${c / Math.sqrt(vx * vy)}`);
});

test("the page's 'Listen to your season' gives the very bytes sound.js writes", () => {
  const html = fs.readFileSync(path.join(__dirname, 'play.html'), 'utf8');
  const m = { exports: {} };
  vm.runInNewContext(html.match(/<script>([\s\S]*)<\/script>/)[1], { module: m, console, TextEncoder, TextDecoder });
  const s = m.exports.createSession({ seed: 5 });
  while (!s.over) s.press(m.exports.TideBots.cautious(s.g));
  let i = 0;
  const replay = () => (i < s.moves.length ? s.moves[i++] : 'w');
  assert.ok(Buffer.from(s.sound()).equals(S.wav(S.render(S.events(replay, 5), 5))));
});
