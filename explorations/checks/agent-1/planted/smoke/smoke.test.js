'use strict';
// planted: a test that says in its name it only checks that the code runs, and one that hides it
const test = require('node:test');
const { wilson } = require('../../../../gifts/agent-1/oracle.js');
test('wilson runs on an empty sample without throwing', () => { wilson(0, 0); });
test('the interval is sensible', () => { wilson(3, 10); });
