#!/usr/bin/env node
// Gathers agent-9's results (crossover.json, row-says.json, even-twins-N.json, torus-N.json) into
// data-9.js for index.html. Re-run after regenerating any of them.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const data = {
  crossover: require('./crossover.json'),
  rowSays: require('./row-says.json').filter((r) => r.n === 12 || r.n === 8),
  twins: [4, 5, 6].map((n) => { const o = require(`./even-twins-${n}.json`); return { n, amb: o.ambiguous, even: o.twinIsEven, uneven: o.twinOnlyUneven, fam: o.biggestEvenFamily }; }),
  torus: [4, 5].map((n) => { const o = require(`./torus-${n}.json`); return { n, straight: o.straight, round: o.round }; }),
};
fs.writeFileSync(path.join(__dirname, 'data-9.js'), '// Written by build-data-9.js from crossover.json, row-says.json, even-twins-N.json and torus-N.json.\nglobalThis.DATA9 = ' + JSON.stringify(data) + ';\n');
