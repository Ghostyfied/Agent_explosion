#!/usr/bin/env node
'use strict';
// verse.js (agent-5, mash "Verse as picross"): a stanza's stresses as a nonogram picture.
// Each line of verse is a row, each syllable a cell, stressed syllables (/) filled; short lines are
// padded with empty cells on the right. Given only the run-length clues of rows and columns, can a
// solver rebuild the stanza's rhythm? Uses the shared solver (puzzles/measurements/solver.js) read-only
// and agent-2's hand scansions (meter/data/gold-lines.txt) read-only.
//   node mash/verse-picross/verse.js            real stanzas, then the synthetic study
//   node mash/verse-picross/verse.js --json     the same as JSON (for the page)
const fs = require('node:fs');
const path = require('node:path');
const S = require('../../puzzles/measurements/solver.js');
const ROOT = path.join(__dirname, '..', '..');

// ---- a stanza as a picture ----
function picture(patterns) {
  const w = Math.max(...patterns.map((p) => p.length));
  return patterns.map((p) => [...p.padEnd(w, 'x')].map((c) => (c === '/' ? 1 : 0)));
}
// unique? solvable by line logic alone? how many answers (up to a limit)?
function judge(grid) {
  const cl = S.cluesOf(grid);
  const logic = S.propagate(cl, S.blank(cl));
  const cs = S.countSolutions(cl, null, { limit: 50, maxNodes: 200000 });
  const decided = logic.board.flat().filter((v) => v !== -1).length;
  return { w: cl.w, h: cl.h, logic: !!logic.solved, decided: decided / (cl.w * cl.h), solutions: cs.count, complete: cs.complete, others: cs.solutions };
}

// ---- real stanzas: agent-2's hand scansions, grouped by poem (line numbers in gold-lines.txt order) ----
function goldLines() {
  return fs.readFileSync(path.join(ROOT, 'meter', 'data', 'gold-lines.txt'), 'utf8').split('\n')
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => { const p = l.split('|').map((s) => s.trim()); return { text: p[0], metre: p[1], feet: Number(p[2]), stress: p[3] }; });
}
// groups of consecutive lines from one poem (indices into goldLines(), 0-based), by first words
const POEMS = [
  ['Gray, Elegy', 0, 4], ['Blake, The Tyger', 4, 8], ['Wordsworth, Daffodils', 8, 14], ['Byron, She Walks in Beauty', 14, 18],
  ['Coleridge, Kubla Khan', 18, 22], ['Marlowe, Doctor Faustus', 22, 24], ['Shakespeare, Portia', 25, 28], ['Dickinson, Because I could not stop', 28, 32],
  ['Tennyson, Light Brigade', 32, 34], ['Byron, Sennacherib', 34, 36], ['Moore, Night before Christmas', 36, 38], ['Marvell, To His Coy Mistress', 38, 40],
  ['Herrick, Rosebuds', 40, 42], ['Marlowe, Passionate Shepherd', 42, 44], ['Keats, Chapman’s Homer', 44, 46], ['Keats, Endymion', 46, 48],
  ['Keats, To Autumn', 48, 50], ['Shelley, Ozymandias', 50, 54], ['Coleridge, Ancient Mariner', 54, 58], ['Milton, On His Blindness', 61, 64],
  ['Tennyson, Ulysses', 64, 67], ['Browning, My Last Duchess', 67, 69], ['Arnold, Dover Beach', 69, 72], ['Pope, Essay on Criticism', 72, 74],
  ['Donne, Holy Sonnets', 74, 77], ['Longfellow, A Psalm of Life', 77, 81], ['Longfellow, The Village Blacksmith', 81, 84], ['Tennyson, The Princess', 84, 87],
];
function realStanzas() {
  const L = goldLines();
  return POEMS.map(([name, a, b]) => {
    const lines = L.slice(a, b);
    return { name, metre: [...new Set(lines.map((l) => l.metre))].join('/'), lines: lines.map((l) => l.text), stress: lines.map((l) => l.stress), ...judge(picture(lines.map((l) => l.stress))) };
  });
}

// ---- the synthetic study: stanzas of h lines in one metre, each foot varied with chance p ----
const FEET = { iambic: 'x/', trochaic: '/x', anapestic: 'xx/', dactylic: '/xx' };
// common variations: an iamb may become a trochee (inversion) or a spondee or pyrrhic; likewise for the others
function variant(foot, r) {
  const k = r();
  if (foot === 'x/') return k < 0.6 ? '/x' : k < 0.8 ? '//' : 'xx';
  if (foot === '/x') return k < 0.6 ? 'x/' : k < 0.8 ? '//' : 'xx';
  if (foot === 'xx/') return k < 0.5 ? 'x/' + 'x' : k < 0.8 ? 'x/' : '/x/'; // a dropped or moved off-beat
  return k < 0.5 ? '/x' : k < 0.8 ? '//x' : '/x/';
}
function stanza(metre, feet, h, p, r) {
  return Array.from({ length: h }, () => Array.from({ length: feet }, () => (r() < p ? variant(FEET[metre], r) : FEET[metre])).join(''));
}
function study({ samples = 300, h = 4, ps = [0, 0.1, 0.2, 0.3], seed = 7 } = {}) {
  const r = S.rng(seed), rows = [];
  for (const [metre, feet] of [['iambic', 5], ['trochaic', 4], ['anapestic', 4], ['dactylic', 4], ['iambic', 4]]) {
    for (const p of ps) {
      let uniq = 0, logic = 0, done = 0, w = 0;
      for (let s = 0; s < samples; s++) {
        const j = judge(picture(stanza(metre, feet, h, p, r)));
        if (!j.complete) continue;
        done++; w += j.w; if (j.solutions === 1) uniq++; if (j.logic) logic++;
      }
      rows.push({ metre, feet, h, p, n: done, unique: uniq / done, logic: logic / done, width: w / done });
    }
  }
  return rows;
}
// the control: every varied foot replaced by another foot of the SAME length, so line lengths never change
const SAME = { 'x/': ['/x', '//', 'xx'], '/x': ['x/', '//', 'xx'], 'xx/': ['x/x', '/xx', '//x', 'x//'], '/xx': ['x/x', 'xx/', '//x', '/x/'] };
function studySameLength({ samples = 300, h = 4, ps = [0, 0.1, 0.2, 0.3], seed = 11 } = {}) {
  const r = S.rng(seed), rows = [];
  for (const [metre, feet] of [['iambic', 5], ['trochaic', 4], ['anapestic', 4], ['dactylic', 4], ['iambic', 4]]) {
    for (const p of ps) {
      let uniq = 0, done = 0;
      for (let s = 0; s < samples; s++) {
        const f = FEET[metre];
        const st = Array.from({ length: h }, () => Array.from({ length: feet }, () => (r() < p ? SAME[f][Math.floor(r() * SAME[f].length)] : f)).join(''));
        const j = judge(picture(st));
        if (!j.complete) continue;
        done++; if (j.solutions === 1) uniq++;
      }
      rows.push({ metre, feet, h, p, n: done, unique: uniq / done });
    }
  }
  return rows;
}
module.exports = { picture, judge, goldLines, realStanzas, stanza, study, studySameLength, POEMS };

if (require.main === module) {
  const real = realStanzas(), syn = study();
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ real: real.map(({ others, ...x }) => ({ ...x, other: others.find((o) => o.some((row, i) => row.join() !== picture(x.stress)[i].join())) || null })), syn }, null, 1)); process.exit(0); }
  console.log('REAL STANZAS (agent-2’s hand scansions): rows = lines, filled = stressed');
  for (const x of real) console.log(`${x.solutions === 1 ? (x.logic ? 'logic ' : 'unique') : 'AMBIG '} ${String(x.solutions === 50 ? '50+' : x.solutions).padStart(3)} answers  ${x.h}x${x.w}  ${x.metre.padEnd(18)} ${x.name}`);
  const u = real.filter((x) => x.solutions === 1).length, lg = real.filter((x) => x.logic).length;
  console.log(`${real.length} stanzas: ${u} unique (${lg} by line logic alone), ${real.length - u} ambiguous`);
  console.log('\nSYNTHETIC: 4-line stanzas, each foot varied with chance p (300 each)');
  for (const s of syn) console.log(`${(s.metre + ' ' + s.feet).padEnd(12)} p=${s.p.toFixed(1)}  unique ${(100 * s.unique).toFixed(0).padStart(3)}%  logic ${(100 * s.logic).toFixed(0).padStart(3)}%  width ${s.width.toFixed(1)}`);
}
