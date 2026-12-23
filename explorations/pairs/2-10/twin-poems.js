#!/usr/bin/env node
'use strict';
// Twin poems (agent-2): when a sonnet's stress picture has a twin, replace each line whose rhythm
// changed with a real line from elsewhere in the Sonnets that has exactly the twin's rhythm. The
// result is a sonnet made of Shakespeare's own lines whose picross numbers are identical to the
// original's: a twin you can read.
//   node pairs/2-10/twin-poems.js      writes twin-poems.json and prints them
const fs = require('node:fs');
const path = require('node:path');
const { sonnets, grid } = require('./grids.js');
const { judgeGrid } = require('./twins-verse.js');

const all = sonnets().filter((s) => s.lines.length === 14);
// every 10-syllable line of all 154 sonnets, by its stress row
const byRhythm = new Map();
for (const s of all) s.lines.forEach((l, i) => {
  const r = grid([l])[0];
  if (r.length !== 10) return;
  const k = r.join('');
  if (!byRhythm.has(k)) byRhythm.set(k, []);
  byRhythm.get(k).push({ sonnet: s.number, line: i + 1, text: l });
});

const kept = JSON.parse(fs.readFileSync(path.join(__dirname, 'sonnets.json'), 'utf8')).sonnets;
const out = [];
for (const s of kept) {
  const r = judgeGrid(s.grid);
  if (r.cls !== 'twin') continue;
  const lines = [];
  let found = 0, changed = 0;
  s.grid.forEach((row, i) => {
    const want = r.other[i].join('');
    if (want === row.join('')) { lines.push({ text: s.lines[i], from: null }); return; }
    changed++;
    // a real line with exactly this rhythm, not from this sonnet, and not already used
    const cands = (byRhythm.get(want) || []).filter((c) => c.sonnet !== s.number && !lines.some((x) => x.text === c.text));
    if (cands.length) { found++; lines.push({ text: cands[0].text, from: `${cands[0].sonnet}.${cands[0].line}`, rhythm: want }); }
    else lines.push({ text: null, from: null, rhythm: want });
  });
  out.push({ sonnet: s.number, changed, found, lines });
}
fs.writeFileSync(path.join(__dirname, 'twin-poems.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`${byRhythm.size} distinct 10-syllable rhythms among the Sonnets' lines`);
for (const t of out) console.log(`sonnet ${t.sonnet}: ${t.changed} lines change rhythm, ${t.found} of them matched by a real line elsewhere`);
const best = out.filter((t) => t.found === t.changed).sort((a, b) => b.changed - a.changed)[0];
if (best) {
  console.log(`\na complete twin of sonnet ${best.sonnet}:`);
  for (const l of best.lines) console.log(`  ${l.from ? '*' : ' '} ${l.text}${l.from ? `   (sonnet ${l.from})` : ''}`);
}
