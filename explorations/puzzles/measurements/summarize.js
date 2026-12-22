#!/usr/bin/env node
'use strict';
// Reads ../data/puzzles.csv (written by run.js) and writes ../data/summary.json: class shares
// per generator, size and density; the corner-swap test; and single-line statistics.
//   node summarize.js [--quick]

const fs = require('fs');
const path = require('path');
const { lineSlack } = require('./run.js');

const quick = process.argv.includes('--quick');
const DATA = path.join(__dirname, '..', 'data');
const csvPath = path.join(DATA, quick ? 'puzzles-quick.csv' : 'puzzles.csv');

function readCsv(file) {
  const [head, ...lines] = fs.readFileSync(file, 'utf8').trim().split('\n');
  const cols = head.split(',');
  return lines.map((l) => {
    const v = l.split(',');
    const r = {};
    cols.forEach((c, i) => { r[c] = v[i] === '' || v[i] === undefined ? null : isNaN(Number(v[i])) ? v[i] : Number(v[i]); });
    return r;
  });
}

// a 95% interval for a share (Wilson), so small groups are not over-read
function wilson(k, n) {
  if (!n) return [null, null];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d, h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [+(c - h).toFixed(3), +(c + h).toFixed(3)];
}

function summarize(rows) {
  const gens = [...new Set(rows.map((r) => r.gen))];
  const sizes = [...new Set(rows.map((r) => r.size))].sort((a, b) => a - b);
  const ps = [...new Set(rows.map((r) => r.p))].sort((a, b) => a - b);
  const groups = [];
  for (const gen of gens) for (const size of sizes) for (const p of ps) {
    const g = rows.filter((r) => r.gen === gen && r.size === size && r.p === p);
    if (!g.length) continue;
    const count = (c) => g.filter((r) => r.cls === c).length;
    const real = g.filter((r) => r.cls !== 'empty');
    groups.push({
      gen, size, p, n: g.length, fair: count('fair'), probe: count('probe'), deep: count('deep'), ambiguous: count('ambiguous'), unknown: count('unknown'), empty: count('empty'),
      meanDensity: real.length ? +(real.reduce((a, r) => a + r.density, 0) / real.length).toFixed(3) : null,
      meanLineDecided: real.length ? +(real.reduce((a, r) => a + r.lineDecided, 0) / real.length).toFixed(3) : null,
      fairShare95: wilson(count('fair'), real.length),
      meanPassesFair: count('fair') ? +(g.filter((r) => r.cls === 'fair').reduce((a, r) => a + r.passes, 0) / count('fair')).toFixed(2) : null,
    });
  }
  const amb = rows.filter((r) => r.cls === 'ambiguous');
  const nearest = {};
  for (const r of amb) { const k = r.nearest === null ? 'none found' : String(r.nearest); nearest[k] = (nearest[k] || 0) + 1; }
  const swap = {
    ambiguous: amb.length,
    withCornerSwap: amb.filter((r) => r.cornerSwap === 1).length,
    withCornerSwap95: wilson(amb.filter((r) => r.cornerSwap === 1).length, amb.length),
    nearestDistance: nearest,
    uniqueWithSwap: rows.filter((r) => (r.cls === 'probe' || r.cls === 'deep') && r.cornerSwap === 1).length,
    byGroup: [],
  };
  // how much line logic leaves open in puzzles with a corner swap: just the 4 corners, or much more?
  swap.openCells = {};
  for (const gen of gens) {
    const a = amb.filter((r) => r.gen === gen && r.cornerSwap === 1);
    const und = a.map((r) => Math.round((1 - r.lineDecided) * r.size * r.size)).sort((x, y) => x - y);
    swap.openCells[gen] = { puzzles: a.length, exactlyFour: und.filter((u) => u === 4).length, median: und.length ? und[und.length >> 1] : null };
  }
  for (const gen of gens) for (const size of sizes) {
    const a = amb.filter((r) => r.gen === gen && r.size === size);
    swap.byGroup.push({ gen, size, ambiguous: a.length, withCornerSwap: a.filter((r) => r.cornerSwap === 1).length });
  }
  const unique = rows.filter((r) => r.cls === 'probe' || r.cls === 'deep');
  return {
    source: path.basename(csvPath), puzzles: rows.length, generators: gens, sizes, densities: ps,
    classes: Object.fromEntries(['fair', 'probe', 'deep', 'ambiguous', 'unknown', 'empty'].map((c) => [c, rows.filter((r) => r.cls === c).length])),
    groups, swap,
    guessing: { unique: unique.length, probeSolvable: unique.filter((r) => r.cls === 'probe').length, meanProbes: unique.length ? +(unique.reduce((a, r) => a + (r.probes || 0), 0) / unique.length).toFixed(2) : null },
    lines: lineSlack(15),
  };
}

if (require.main === module) {
  const rows = readCsv(csvPath);
  const s = summarize(rows);
  fs.writeFileSync(path.join(DATA, quick ? 'summary-quick.json' : 'summary.json'), JSON.stringify(s, null, 1) + '\n');
  console.log(JSON.stringify({ classes: s.classes, swap: { ambiguous: s.swap.ambiguous, withCornerSwap: s.swap.withCornerSwap, nearestDistance: s.swap.nearestDistance, uniqueWithSwap: s.swap.uniqueWithSwap }, guessing: s.guessing }));
}
module.exports = { readCsv, summarize, wilson };
