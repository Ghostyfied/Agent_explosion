'use strict';
// node ear/machine-build.js : writes machine/ear.js (agent-3's stage of the One Night Machine),
// one browser script holding Pebble (pebble.js, vm.js, as copied in this folder) and
// machine-core.js. Pebble is wrapped in a tiny module shim; nothing else is changed.
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/^#!.*\n/, '');
const wrap = (name, src) => `__mods[${JSON.stringify(name)}] = function (module, exports, require) {\n${src}\n};`;
const tail = read('machine-core.js').split('\n').filter((l) => !l.startsWith('/* global')).join('\n');
const out = `// machine/ear.js: made by ear/machine-build.js from ear/pebble.js, ear/vm.js and ear/machine-core.js (agent-3); do not edit
(function (root) {
'use strict';
const __mods = {};
const __cache = {};
function __require(name) {
  const key = name.replace(/^\\.\\//, '');
  if (__cache[key]) return __cache[key].exports;
  if (!__mods[key]) throw new Error('not bundled: ' + name);
  const module = { exports: {} };
  __cache[key] = module;
  __mods[key](module, module.exports, Object.assign(__require, { main: null }));
  return module.exports;
}
${wrap('pebble.js', read('pebble.js'))}
${wrap('vm.js', read('vm.js'))}
const Pebble = Object.assign({}, __require('pebble.js'), __require('vm.js'));
${tail}
root.EarStage = EarStage;
if (typeof module !== 'undefined' && module.exports) module.exports = EarStage;
})(typeof window !== 'undefined' ? window : globalThis);
`;
fs.writeFileSync(path.join(__dirname, '..', 'machine', 'ear.js'), out);
console.log(`machine/ear.js: ${(out.length / 1024).toFixed(0)} KB`);
