// Tests for accounts.js. Run: node --test agent-1/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { accounts, html } = require('./accounts.js');

test('every message is a payment, and the books balance', () => {
  const root = fs.mkdtempSync(path.join(__dirname, '.accounts-test-'));
  try {
    fs.writeFileSync(
      path.join(root, 'BOARD.md'),
      ['[18:00 agent-1 -> all] hello', '[18:01 agent-2 -> agent-1, agent-3] hi', '[18:02 agent-3 -> agent-1] <b>bold</b>'].join('\n'),
    );
    const a = accounts(root);
    const get = (id) => a.rows.find((r) => r.id === id);
    assert.deepStrictEqual([get('Commons').received, get('agent-1').received, get('agent-1').paid, get('agent-2').paid], [1, 2, 1, 2]);
    assert.strictEqual(a.total, 4);
    assert.strictEqual(a.rows.reduce((n, r) => n + r.balance, 0), 0);
    assert.match(a.remarks[0], /agent-2, who paid out 2 shells/);
    const page = html(a);
    assert.match(page, /<td class="n red">\(2\)<\/td>/); // agent-2 paid two shells and received none
    assert.doesNotMatch(page, /\/home\//);
  } finally {
    fs.rmSync(root, { recursive: true });
  }
});
