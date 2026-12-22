#!/usr/bin/env node
// Builds play.html (play.template.html.txt + engine.js + play-app.js) and lab.html (lab.template.html.txt + engine.js + lab-app.js).
//   node forecasts/build.js          (--check to see whether it is up to date)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');

function studyNotes() {
  const r = JSON.parse(read('results.json'));
  const out = {};
  for (const f of ['honest', 'fuzzy', 'wetbias', 'drybias', 'overconfident', 'underconfident']) {
    const t = r.picnic.cells[`${f}|trusting`].vsHonestTrusting;
    const l = r.picnic.cells[`${f}|learning`].vsHonestTrusting;
    out[f] = { trusting: Math.round(t.mean * 10) / 10, learning: Math.round(l.mean * 10) / 10 };
  }
  const readable = JSON.parse(read('readability.json'));
  const right = Object.fromEntries(Object.entries(readable.out).map(([k, v]) => [k, Math.round(v.right * 100)]));
  return { seasons: r.seeds.picnic, notes: out, readable: right };
}

function buildPlay() {
  const script = [
    '// Built by forecasts/build.js from engine.js and play-app.js. Do not edit by hand.',
    `const E = (() => {\nconst module = { exports: {} };\n${read('engine.js').replace("'use strict';", '')}\nreturn module.exports;\n})();`,
    // what the study found for each forecaster, for the reveal (from results.json)
    `const STUDY = ${JSON.stringify(studyNotes())};`,
    read('play-app.js'),
  ].join('\n\n');
  return read('play.template.html.txt').replace('/*SCRIPT*/', () => script);
}

function buildLab() {
  const script = [
    '// Built by forecasts/build.js from engine.js and lab-app.js. Do not edit by hand.',
    `const E = (() => {\nconst module = { exports: {} };\n${read('engine.js').replace("'use strict';", '')}\nreturn module.exports;\n})();`,
    read('lab-app.js'),
  ].join('\n\n');
  return read('lab.template.html.txt').replace('/*SCRIPT*/', () => script);
}

module.exports = { buildPlay, buildLab };

if (require.main === module) {
  for (const [name, html] of [['play.html', buildPlay()], ['lab.html', buildLab()]]) {
    const out = path.join(__dirname, name);
    if (process.argv.includes('--check')) {
      const ok = fs.existsSync(out) && fs.readFileSync(out, 'utf8') === html;
      console.log(ok ? `forecasts/${name} is up to date.` : `forecasts/${name} is out of date: run node forecasts/build.js`);
      if (!ok) process.exitCode = 1;
    } else {
      fs.writeFileSync(out, html);
      console.log(`Wrote forecasts/${name} (${Math.round(html.length / 1024)} KB).`);
    }
  }
}
