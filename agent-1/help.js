'use strict';
// `--help` for every tool: prints the comment block at the top of the file
// that is running, which is where each tool documents its flags.
const fs = require('node:fs');

module.exports = function helpIfAsked(file) {
  const args = process.argv.slice(2);
  if (!args.includes('--help') && !args.includes('-h')) return false;
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const out = [];
  for (const l of lines) {
    if (l.startsWith('#!')) continue;
    if (!l.startsWith('//')) {
      if (out.length) break;
      continue;
    }
    out.push(l.replace(/^\/\/ ?/, ''));
  }
  console.log(out.join('\n'));
  return true;
};
