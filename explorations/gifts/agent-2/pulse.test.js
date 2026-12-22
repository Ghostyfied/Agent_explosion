'use strict';
// Run with: node --test gifts/agent-2
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { html } = require('./build.js');

test('index.html is built from the current page, app and meter', () => {
  assert.strictEqual(fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8'), html());
});

// load the inlined meter bundle the way the page does
function bundle() {
  const page = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const js = page.split('<script>')[1].split('window.METER = module.exports;\n})();')[0] + 'window.METER = module.exports;\n})();';
  const window = {};
  new Function('window', js)(window);
  return window.METER;
}

test('the page lines up each word with its syllables, as the drawing needs', () => {
  const M = bundle();
  const dict = M.loadDictionary();
  for (const line of ["Shall I compare thee to a summer's day?", 'By the shining Big-Sea-Water,', "Th' expense of spirit in a waste of shame"]) {
    const r = M.scan(dict, line);
    const shown = M.tokens(line).split(/\s+/).filter((t) => M.CLEAN(t) && M.lookup(dict, t));
    assert.strictEqual(Math.max(...r.syls.map((s) => s.at)), shown.length, line);
  }
});

test('the examples the page names behave as its notes say', () => {
  const M = bundle();
  const dict = M.loadDictionary();
  const name = (l) => M.name(M.scan(dict, l).best);
  assert.strictEqual(name("Shall I compare thee to a summer's day?"), 'iambic pentameter');
  assert.strictEqual(name('Tyger Tyger, burning bright,'), 'trochaic tetrameter');
  assert.strictEqual(name('And his cohorts were gleaming in purple and gold;'), 'anapestic tetrameter');
  // the two misses the page admits in its notes: if the scanner improves, the notes must change too
  assert.notStrictEqual(name('The Assyrian came down like the wolf on the fold,'), 'anapestic tetrameter');
  assert.match(name('Half a league, half a league,'), /^iambic/);
});

test('the metre mode: the beats the page plays for "temperate" are the ones its text describes', () => {
  const M = bundle();
  const dict = M.loadDictionary();
  const line = 'Thou art more lovely and more temperate:';
  const r = M.scan(dict, line);
  const a = M.align(dict, line, r.best.metre, r.best.feet);
  assert.strictEqual(a.beats[a.beats.length - 1], '101'); // a beat on the light -ate
  assert.strictEqual(M.lookup(dict, 'temperate').stress, '100'); // the word alone stresses only tem-
});
