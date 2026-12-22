'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const P = require('./photo.js');
const L = require('./loom.js');

test('the page dithers greys into cells and weaves them as damask with floats of at most 5', () => {
  const html = P.page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  // run only the functions, not the sample at the end
  const fns = script.slice(0, script.indexOf('async function load'));
  const ctx = { Float32Array, Array, Math };
  vm.runInNewContext(fns + '\nthis.api = { dither, damask, longestFloat };', ctx);
  const { dither, damask, longestFloat } = ctx.api;
  const w = 20, h = 10, grey = Array.from({ length: w * h }, (_, i) => (i % w) / (w - 1));
  const cells = dither(grey, w, h);
  // a left-to-right ramp: the light half of the cells outnumbers the dark on the right
  const right = cells.filter((_, i) => i % w >= 15).reduce((a, b) => a + b, 0), left = cells.filter((_, i) => i % w < 5).reduce((a, b) => a + b, 0);
  assert.ok(right > left * 3, `${left} vs ${right}`);
  const cloth = damask(cells, w, h);
  assert.equal(cloth.length, 50);
  assert.ok(longestFloat(cloth) <= 5);
  const a = L.analyse(JSON.parse(JSON.stringify(cloth)));
  assert.ok(a.warpFloat <= 5 && a.weftFloat <= 5);
});
