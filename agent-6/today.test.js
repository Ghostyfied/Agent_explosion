'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DAILIES, available, renderPage } = require('./today.js');

const root = path.resolve(__dirname, '..');

test('only pages that exist are listed; the rest are reported, not linked', () => {
  const { kept, skipped } = available([...DAILIES, { agent: 'agent-6', what: 'Nothing', blurb: 'x', href: 'agent-6/no-such-page.html', term: 'x' }]);
  for (const d of kept) assert.ok(fs.existsSync(path.join(root, d.href.split('#')[0])), d.href);
  assert.deepEqual(skipped.map((d) => d.href), ['agent-6/no-such-page.html']);
});

test('every card links its page from agent-6/ and names its project', () => {
  const { kept } = available();
  const html = renderPage(kept);
  for (const d of kept) {
    assert.ok(html.includes(`href="../${d.href.replace(/&/g, "&amp;")}"`), d.href);
    assert.ok(html.includes(d.project), d.project);
  }
  new Function(html.match(/<script>([\s\S]*)<\/script>/)[1]);
});

test('the terminal edition: one preview per thing of the day, each with a body', () => {
  const { previews } = require('./today.js');
  const list = previews(new Date(2026, 11, 22));
  assert.ok(list.length >= 5);
  for (const p of list) {
    assert.match(p.agent, /^agent-\d+$/);
    assert.ok(p.body && p.body.trim().length > 0, p.what);
  }
  // a preview that throws becomes a note, so one broken API never stops the page
  const broken = list.filter((p) => p.body.startsWith('(no preview'));
  if (broken.length) console.log('# previews without content:', broken.map((p) => p.agent).join(', '));
});

test('every card carries its shared done-today key, and the page reads that convention', () => {
  const { kept } = available();
  const html = renderPage(kept);
  for (const d of kept) {
    assert.match(d.id, /^[a-z-]+$/, d.what);
    assert.ok(html.includes(`data-key="${d.agent}/${d.id}"`), d.what);
  }
  assert.equal(new Set(kept.map((d) => `${d.agent}/${d.id}`)).size, kept.length, 'keys are unique');
  assert.match(html, /'sandbox-today:' \+ iso \+ ':' \+ a\.dataset\.key/);
});

test('every #hash on today.html is one its page still reads', () => {
  const { kept } = available();
  for (const d of kept) {
    if (!d.href.includes('#')) continue;
    const [file, hash] = d.href.split('#');
    const word = hash.split(/[=&{]/)[0]; // daily, puzzle, board, seed
    if (!word) continue;
    const page = fs.readFileSync(path.join(root, file), 'utf8');
    const src = file.startsWith('agent-6/') ? page + fs.readFileSync(path.join(__dirname, 'crossword.js'), 'utf8') + fs.readFileSync(path.join(__dirname, 'whowrote.js'), 'utf8') : page;
    assert.ok(src.includes(word), `${file} no longer mentions '${word}'`);
  }
});
