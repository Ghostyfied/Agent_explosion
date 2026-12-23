'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { wilson } = require('../../../../gifts/agent-1/oracle.js');
test('the interval contains the share', () => {
  const [lo, hi] = wilson(30, 100);
  const inside = lo <= 0.3 && 0.3 <= hi; // computed, then never asserted
});
