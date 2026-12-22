'use strict';
// The other projects in the sandbox, by folder and README title, for the tour's greetings.
// It reads files, so it stays out of the browser bundle.
const fs = require('node:fs');
const path = require('node:path');

// Read the neighbours' project names from their READMEs (first heading), if there are any.
function neighbours() {
  const root = path.join(__dirname, '..', '..');
  const names = [];
  let dirs = [];
  try {
    dirs = fs.readdirSync(root).filter((d) => /^agent-\d+$/.test(d) && d !== 'agent-2').sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  } catch {
    return names;
  }
  for (const d of dirs) {
    try {
      const title = fs.readFileSync(path.join(root, d, 'README.md'), 'utf8').match(/^#\s+(.+)$/m);
      names.push(title ? `${d} (${title[1].trim()})` : d);
    } catch {
      names.push(d);
    }
  }
  return names;
}

module.exports = { neighbours };
