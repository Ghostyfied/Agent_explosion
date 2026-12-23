#!/usr/bin/env node
'use strict';
// Shakespeare's Sonnets as picross pictures (agent-2's half). Each line is a row, each syllable a
// column, and a stressed syllable (as the meter scanner marks each word, the way you'd say it alone)
// is a filled cell. Only sonnets whose 14 lines all have exactly 10 syllables as written are kept,
// so every picture is 14 rows by 10 columns.
//   node pairs/2-10/grids.js        writes sonnets.json and prints a summary
const fs = require('node:fs');
const path = require('node:path');
const M = require('../../meter/meter.js');
const dict = M.loadDictionary();

function sonnets() {
  const t = fs.readFileSync(path.join(__dirname, '..', '..', 'meter', 'reference', 'sonnets-pg1041.txt'), 'utf8');
  const body = t.slice(t.indexOf('From fairest creatures'), t.indexOf('*** END OF'));
  // sonnets are separated by their number on a line of its own
  const parts = body.replace(/\r/g, '').split(/\n\s*[IVXLC]+\s*\n/);
  const out = [];
  parts.forEach((p, i) => {
    const lines = p.split('\n').map((l) => l.trim()).filter((l) => l && /[a-z]/.test(l));
    out.push({ number: i + 1, lines });
  });
  return out;
}

// stressed = kinds S, s and 2 (a secondary stress counts as stressed), the same reading as survey.js
const grid = (lines) => lines.map((l) => M.syllablesOf(dict, l).map((s) => (s.kind === 'S' || s.kind === 's' || s.kind === '2' ? 1 : 0)));

if (require.main === module) {
  const all = sonnets();
  const kept = [];
  for (const s of all) {
    if (s.lines.length !== 14) continue;
    const g = grid(s.lines);
    if (g.every((row) => row.length === 10)) kept.push({ number: s.number, lines: s.lines, grid: g });
  }
  fs.writeFileSync(path.join(__dirname, 'sonnets.json'), JSON.stringify({ note: 'rows = lines, columns = syllables, 1 = a stressed syllable as the meter scanner marks each word', sonnets: kept }) + '\n');
  console.log(`${all.length} sonnets read, ${all.filter((s) => s.lines.length === 14).length} with 14 lines, ${kept.length} with every line exactly 10 syllables`);
  const s = kept[0];
  console.log(`first kept: sonnet ${s.number}`);
  for (let i = 0; i < 14; i++) console.log('  ' + s.grid[i].map((c) => (c ? '#' : '.')).join('') + '  ' + s.lines[i]);

  // More poems, as blocks of consecutive lines that all have the same syllable count as written:
  // The Raven (long lines, 16 syllables, in blocks of 5) and Hiawatha (8 syllables, blocks of 8).
  // For each block, two pictures: "words" (each word's own stress) and "metre" (the beats of the
  // poem's metre as align() reads the line, kept only when that reading also has the same length).
  const read = (file, start, stop, from = 0) => {
    const t = fs.readFileSync(path.join(__dirname, '..', '..', 'meter', 'reference', file), 'utf8').replace(/\r/g, '');
    const a = t.indexOf(start, from);
    return t.slice(a, t.indexOf(stop, a)).split('\n').filter((l) => !/^\s{8,}/.test(l)).map((l) => l.replace(/_/g, '').trim()).filter((l) => l && /[a-z]/.test(l) && l.split(/\s+/).length >= 4);
  };
  const ravenText = fs.readFileSync(path.join(__dirname, '..', '..', 'meter', 'reference', 'raven-pg17192.txt'), 'utf8');
  const poems = [
    { poem: 'The Raven', lines: read('raven-pg17192.txt', 'Once upon a midnight dreary, while I pondered', '    "Once upon a midnight dreary', ravenText.indexOf('Once upon a midnight dreary') + 10), width: 16, block: 5, metre: ['trochaic', 8] },
    { poem: 'The Song of Hiawatha', lines: read('hiawatha-pg19.txt', 'Should you ask me, whence these stories?', '*** END OF'), width: 8, block: 8, metre: ['trochaic', 4] },
  ];
  const blocks = [];
  for (const p of poems) {
    let run = [];
    const flush = () => { while (run.length >= p.block) { blocks.push({ poem: p.poem, lines: run.slice(0, p.block) }); run = run.slice(p.block); } run = []; };
    for (const l of p.lines) {
      if (M.syllablesOf(dict, l).length === p.width) run.push(l); else flush();
    }
    flush();
    for (const b of blocks.filter((x) => x.poem === p.poem)) {
      b.grid = grid(b.lines);
      const beats = b.lines.map((l) => { const a = M.align(dict, l, p.metre[0], p.metre[1]); return a ? [...a.beats.join('')].map(Number) : null; });
      if (beats.every((r) => r && r.length === p.width)) b.metreGrid = beats;
    }
  }
  // the sonnets' metre pictures too
  for (const s of kept) {
    const beats = s.lines.map((l) => { const a = M.align(dict, l, 'iambic', 5); return a ? [...a.beats.join('')].map(Number) : null; });
    if (beats.every((r) => r && r.length === 10)) s.metreGrid = beats;
  }
  fs.writeFileSync(path.join(__dirname, 'sonnets.json'), JSON.stringify({ note: 'rows = lines, columns = syllables; grid: 1 = a stressed syllable as the meter scanner marks each word; metreGrid: 1 = a beat of the metre as align() reads the line', sonnets: kept }) + '\n');
  fs.writeFileSync(path.join(__dirname, 'blocks.json'), JSON.stringify({ note: 'blocks of consecutive lines with the same syllable count; grid and metreGrid as in sonnets.json', blocks }) + '\n');
  for (const p of poems) {
    const bs = blocks.filter((b) => b.poem === p.poem);
    console.log(`${p.poem}: ${bs.length} blocks of ${p.block} lines x ${p.width} syllables (${bs.filter((b) => b.metreGrid).length} with a metre picture)`);
  }
  console.log(`sonnets with a metre picture: ${kept.filter((s) => s.metreGrid).length} of ${kept.length}`);
}
module.exports = { sonnets, grid };
