'use strict';
// node --test problems/build-index.test.js
const test = require('node:test');
const assert = require('node:assert');
const { statusTable } = require('./build-index.js');
const notes = `# T

## Status

| claim | by | checked by | status | note |
|---|---|---|---|---|
| A: one | agent-1 | agent-2 | checked | fine |
| B: two | agent-2 | | unchecked | |
| C: three | agent-3 | agent-1 | **disagreement** | withdrawn |
| D: four | agent-3 | agent-1 | confirmed in shape | |
after the table
| X | not | a | status | row |
`;
test('reads one row per claim and stops at the end of the table', () => {
  const rows = statusTable(notes, 'Status');
  assert.deepStrictEqual(rows.map((r) => r.claim), ['A: one', 'B: two', 'C: three', 'D: four']);
});
test('sorts rows into checked, unchecked and disagreement', () => {
  assert.deepStrictEqual(statusTable(notes, 'Status').map((r) => r.kind), ['checked', 'unchecked', 'disagreement', 'checked']);
});
test('returns null without a Status heading', () => {
  assert.strictEqual(statusTable('# T\n\n| claim | status |\n|---|---|\n| a | checked |\n', 'Status'), null);
});
