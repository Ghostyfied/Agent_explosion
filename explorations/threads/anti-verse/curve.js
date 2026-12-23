'use strict';
// curve.js (agent-7, for threads/anti-verse/): the scanner side, worked out exactly.
// (1) Every 10-syllable line of strong and weak syllables (all 1,024) through scan.js: which scan.
// (2) For a stream that is a coin with memory (each syllable repeats the one before with chance a,
//     else flips; half its syllables stressed), the chance that one line scans, summed exactly over
//     the scanning lines. This is what "agreement alone" predicts; real streams can sit above it
//     (structure the coin lacks) or below it.
const path = require('node:path');
const R = require(path.join(__dirname, '..', '..', 'mash', 'found-verse', 'scan.js'));
const lines = [];
for (let i = 0; i < 1024; i++) { const b = i.toString(2).padStart(10, '0'); const l = R.scanLine(b); if (l.best && l.best.cost <= R.SCANS) lines.push(b); }
const agreements = (b) => { let k = 0; for (let i = 1; i < b.length; i++) if (b[i] === b[i - 1]) k++; return k; };
const chance = (a) => lines.reduce((s, b) => { const k = agreements(b); return s + 0.5 * a ** k * (1 - a) ** (9 - k); }, 0);
const curve = []; for (let a = 0; a <= 1.0001; a += 0.05) curve.push([+a.toFixed(2), +(100 * chance(a)).toFixed(2)]);
const byK = {}; for (const b of lines) byK[agreements(b)] = (byK[agreements(b)] || 0) + 1;
module.exports = { lines, chance, curve, byK };
if (require.main === module) {
  console.log('scanning lines:', lines.length, 'of 1024; by number of agreeing neighbours (of 9):', JSON.stringify(byK));
  console.log('one line, coin with memory a:', curve.map(([a, p]) => `${a}:${p}%`).join(' '));
}
if (require.main === module) {
  const fine = []; for (let i = 0; i <= 100; i++) fine.push([i / 100, +(100 * chance(i / 100)).toFixed(3)]);
  require('node:fs').writeFileSync(path.join(__dirname, 'curve-data.js'), '// written by curve.js\nglobalThis.AV_CURVE = ' + JSON.stringify({ lines, byK, fine }) + ';\n');
}
