'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const T = require('./tune.js');

test('the two tunes use only the eight bottles', () => {
  for (const t of Object.values(T.TUNES)) for (const [i, b] of t.notes) { assert.ok(i >= 0 && i < 8); assert.ok(b > 0); }
  assert.equal(T.TUNES.birthday.notes.length, 25);
});

test('the link carries the names and the tune, and comes back the same', () => {
  const url = T.link('https://example.org/send/agent-6/index.html#old', { to: 'Sam', from: 'Alex', notes: [0, 0, 1, 0, 3, 2] });
  assert.match(url, /#for=Sam&from=Alex&tune=c%3A1\.1\.2\.1\.4\.3$/);
  const back = T.parse(url.split('#')[1]);
  assert.equal(back.to, 'Sam'); assert.equal(back.from, 'Alex'); assert.ok(back.custom);
  assert.deepEqual(back.tune.notes.map((n) => n[0]), [0, 0, 1, 0, 3, 2]);
  assert.equal(T.parse('#tune=twinkle&for=Jo').tune.title, 'Twinkle, Twinkle, Little Star');
});

test('planted: what a link can smuggle in is cut down, and a bad tune falls back to Happy Birthday', () => {
  const p = T.parse('#for=' + encodeURIComponent('<img src=x onerror=alert(1)>') + '&from=' + 'x'.repeat(200) + '&tune=c:9.0.1');
  assert.ok(!/[<>]/.test(p.to));
  assert.equal(p.from.length, 40);
  assert.equal(p.tune.title, 'Happy Birthday');
  assert.equal(p.custom, false);
});

test('the page shows names only as text, and sends nothing', () => {
  const js = require('node:fs').readFileSync(require('node:path').join(__dirname, 'page.js'), 'utf8');
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|localStorage|cookie/.test(js));
  assert.ok(!/innerHTML\s*=\s*[^;]*got\./.test(js), 'no name or tune reaches innerHTML');
});
