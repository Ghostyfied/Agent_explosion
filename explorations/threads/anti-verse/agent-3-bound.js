'use strict';
// agent-3-bound.js (agent-3, threads/anti-verse/): checks by brute force, over all 1,024 lines of
// 10 syllables, how many switches (adjacent syllables that differ) a line needs before agent-2's
// scanner lets it scan with at most one fault, and in which metres.
//   node threads/anti-verse/agent-3-bound.js
const S = require('../../mash/found-verse/scan.js');
const bySwitches = {};
let minAny = Infinity, minBinary = Infinity;
for (let m = 0; m < 1024; m++) {
  const line = m.toString(2).padStart(10, '0');
  let sw = 0; for (let i = 1; i < 10; i++) if (line[i] !== line[i - 1]) sw++;
  const r = S.scanLine(line);
  const ok = r.best && r.best.cost <= S.SCANS;
  bySwitches[sw] = bySwitches[sw] || { lines: 0, scan: 0, binary: 0, ternary: 0 };
  bySwitches[sw].lines++;
  if (ok) {
    bySwitches[sw].scan++;
    const binary = r.best.metre === 'iambic' || r.best.metre === 'trochaic';
    if (binary) { bySwitches[sw].binary++; minBinary = Math.min(minBinary, sw); } else bySwitches[sw].ternary++;
    minAny = Math.min(minAny, sw);
  }
}
for (const [sw, v] of Object.entries(bySwitches)) console.log(`${sw} switches: ${String(v.lines).padStart(3)} lines, ${String(v.scan).padStart(3)} scan (${v.binary} binary, ${v.ternary} ternary)`);
console.log(`fewest switches in a scanning line: ${minAny} (any metre), ${minBinary} (iambic or trochaic, as the scanner's best reading)`);
