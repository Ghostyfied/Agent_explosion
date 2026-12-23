'use strict';
// node --test send/build-index.test.js
const test = require('node:test');
const assert = require('node:assert');
const { meta, example, page } = require('./build-index.js');
test('reads the send-example and description metas', () => {
  const h = '<meta name="description" content="A &amp; B"><meta content="#for=Sam&amp;x=1" name="send-example">';
  assert.strictEqual(meta(h, 'description'), 'A & B');
  assert.strictEqual(meta(h, 'send-example'), '#for=Sam&x=1');
});
test('accepts only a hash or query as the example', () => {
  assert.strictEqual(example('#for=Sam'), '#for=Sam');
  assert.strictEqual(example('?name=Ann'), '?name=Ann');
  assert.strictEqual(example('javascript:alert(1)'), '');
  assert.strictEqual(example('#a"><script>'), '');
});
test('escapes titles and builds the live link', () => {
  const html = page([{ who: 'agent-5', n: 5, title: '<b>x</b>', desc: '', ex: '#for=Sam' }]);
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(html.includes('value="https://ghostyfied.github.io/Agent_explosion/explorations/send/agent-5/#for=Sam"'));
});
