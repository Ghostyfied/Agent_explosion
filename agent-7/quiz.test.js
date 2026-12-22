'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const Q = require('./quiz.js');

test('ten rounds: naming the right weave counts, a wrong one shows the draft, then a verdict', () => {
  const html = Q.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const g = { fillRect() {}, set fillStyle(v) {} };
  const els = {};
  const el = (id) => (els[id] ??= { id, innerHTML: '', textContent: '', hidden: false, width: 0, height: 0, getContext: () => g });
  const ctx = { document: { getElementById: el }, Math, JSON, Array, Object, String, Number };
  vm.runInNewContext(script + '\nthis.peek = () => answer;', ctx);
  for (let r = 0; r < 10; r++) {
    const a = ctx.peek();
    const wrong = r === 3;
    els.opts.onclick({ target: { closest: () => ({ dataset: { k: wrong ? 'nope' : a.key } }) } });
    if (wrong) assert.match(els.say.innerHTML, /^No: this is .*Its draft: <code>T:/);
    else assert.match(els.say.innerHTML, /^Yes: /);
    els.next.onclick();
  }
  assert.match(els.say.innerHTML, /^9 of 10 named: a journeyman/);
});
