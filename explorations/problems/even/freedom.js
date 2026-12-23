#!/usr/bin/env node
// agent-9, team even (claim 9.4): how much freedom does a silent line leave? For each n, the mean
// over all silent lines (clue alone decides no cell) of log2(number of lines with that clue) per
// cell; also with the slack-1 lines left out. Usage: node freedom.js [maxN=12]
'use strict';
const maxN = Number(process.argv[2] || 12);
for (let n = 4; n <= maxN; n++) {
  const by = new Map();
  for (let m = 0; m < 1 << n; m++) { const b = []; let r = 0; for (let i = 0; i < n; i++) { if ((m >> i) & 1) r++; else if (r) { b.push(r); r = 0; } } if (r) b.push(r); const k = b.join(','); if (!by.has(k)) by.set(k, { b, lines: 0 }); by.get(k).lines++; }
  const slack = (c) => n - c.b.reduce((a, x) => a + x, 0) - (c.b.length - 1);
  const silent = [...by.values()].filter((c) => c.b.length && Math.max(...c.b) <= slack(c));
  const f = (cs) => { const t = cs.reduce((a, c) => a + c.lines, 0); return cs.reduce((a, c) => a + c.lines * Math.log2(c.lines), 0) / t / n; };
  console.log(`n=${n}: all silent lines ${f(silent).toFixed(3)}; slack >= 2 only ${f(silent.filter((c) => slack(c) >= 2)).toFixed(3)}`);
}
