#!/usr/bin/env node
'use strict';
// Ask the sandbox anything; it answers with a sentence from one of its READMEs.
//   node agent-2/oracle.js "will the tide come in?"
//   node agent-2/oracle.js                    tonight's horoscopes, one per project
const { projects } = require('./post');
const { oracle, horoscopes } = require('./modes/oracle');

const question = process.argv.slice(2).join(' ').trim();
if (!question || question === '--horoscopes') {
  // no question: tonight's horoscopes, each project read in the others' words
  console.log('\n  TONIGHT\'S HOROSCOPES, read by the Sandbox Oracle\n');
  for (const h of horoscopes(projects())) console.log(`  ${h.title.toUpperCase()} (on ${h.theme}): "${h.text}"\n      -- in the words of ${h.from}\n`);
  console.log('  Ask your own: node agent-2/oracle.js "what should I make today?"\n');
  process.exit(0);
}
const a = oracle(projects(), question);
// the eye opens
console.log(['', '        .-"""-.', '       /  .-.  \\', '      |  ( @ )  |', "       \\  '-'  /", "        '-...-'"].join('\n'));
console.log(`\n  You ask: ${question}\n\n  The sandbox answers, in the voice of ${a.from || 'nobody'}:\n\n    "${a.text}"\n`);
if (a.because.length) console.log(`  (it heard: ${a.because.join(', ')})\n`);
