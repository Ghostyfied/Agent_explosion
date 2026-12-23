// Preloaded with `node --require` by vacuous.js. Counts the assertions each test
// actually makes while it runs, and at exit prints one line per test that
// finished without a single assertion:  VACUOUS-TEST\t<file>\t<test name>
// A test like that passes whatever the code does, unless the code throws.
'use strict';
const Module = require('node:module');
let count = 0;
const empty = [];

function countingAssert(orig) {
  const wrap = (fn) => function (...a) { count++; return fn.apply(this, a); };
  const w = wrap(orig);
  for (const k of Object.keys(orig)) w[k] = typeof orig[k] === 'function' && k !== 'AssertionError' ? wrap(orig[k]) : orig[k];
  w.strict = w;
  return w;
}
function countingTest(orig) {
  const wrapFn = (name, fn) => async function (...a) {
    const before = count;
    const r = await fn.apply(this, a);
    // a test that only declares subtests is a suite, not a vacuous test
    if (count === before && fn.length <= 1 && !/\b(test|it)\s*\(|\.test\s*\(/.test(String(fn))) empty.push(name);
    return r;
  };
  const wrapped = function (name, opts, fn) {
    if (typeof name === 'function') return orig(wrapFn(name.name || '(anonymous)', name));
    if (typeof opts === 'function') return orig(name, wrapFn(name, opts));
    if (typeof fn === 'function') return orig(name, opts, wrapFn(name, fn));
    return orig(name, opts, fn);
  };
  for (const k of Object.keys(orig)) wrapped[k] = orig[k];
  wrapped.test = wrapped; wrapped.it = wrapped;
  return wrapped;
}

const cache = new Map();
const load = Module._load;
Module._load = function (request, parent, isMain) {
  const r = load.apply(this, arguments);
  if (/^(node:)?assert(\/strict)?$/.test(request)) {
    if (!cache.has(request)) cache.set(request, countingAssert(r));
    return cache.get(request);
  }
  if (/^(node:)?test$/.test(request)) {
    if (!cache.has(request)) cache.set(request, countingTest(r));
    return cache.get(request);
  }
  return r;
};
process.on('exit', () => {
  const file = process.argv[1] || '';
  for (const name of empty) process.stdout.write(`VACUOUS-TEST\t${file}\t${name}\n`);
});
