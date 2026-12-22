#!/usr/bin/env node
'use strict';
// How good is it? Three honest measurements, printed as a report:
//   1. the hand-written dictionary against the CMU Pronouncing Dictionary (an independent reference)
//   2. the rules alone on held-out words (in CMU but not in the hand-written dictionary)
//   3. whole poems: do Shakespeare's Sonnets scan as iambic pentameter, and Hiawatha as trochaic tetrameter?
// CMU is used only to grade, never to build: the dictionary and the rules were written without it.
//   node meter/evaluate.js            (add --misses to list sample errors)
const fs = require('node:fs');
const path = require('node:path');
const M = require('./meter');

const REF = path.join(__dirname, 'reference');
const showMisses = process.argv.includes('--misses');

// ---------- the CMU reference: word -> stress digits per syllable (all variants) ----------
const cmu = new Map();
for (const line of fs.readFileSync(path.join(REF, 'cmudict.dict'), 'utf8').split('\n')) {
  const m = /^([a-z'.-]+)(?:\(\d+\))?\s+(.*?)(?:\s+#.*)?$/.exec(line);
  if (!m) continue;
  const digits = (m[2].match(/\d/g) || []).join('');
  if (!cmu.has(m[1])) cmu.set(m[1], []);
  cmu.get(m[1]).push(digits);
}
const primary = (d) => d.indexOf('1');

const dict = M.loadDictionary();
const empty = new Map();
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : 'n/a');
const out = [];
const say = (s = '') => out.push(s);

// a word is right if ANY of CMU's pronunciations agrees (CMU lists variants like "every" 2 or 3 syllables)
function grade(words, stressOf) {
  let n = 0, syl = 0, stressN = 0, stressOk = 0;
  const misses = [];
  for (const w of words) {
    const refs = cmu.get(w);
    if (!refs) continue;
    n++;
    const mine = stressOf(w);
    const sameCount = refs.filter((r) => r.length === mine.length);
    if (sameCount.length) syl++;
    else misses.push(`${w}: ${mine.length} syllables, CMU ${refs.map((r) => r.length).join('/')}`);
    // stress only where it is meaningful: polysyllables whose syllable count matches
    if (mine.length > 1 && sameCount.length) {
      stressN++;
      if (sameCount.some((r) => primary(r) === primary(mine))) stressOk++;
      else misses.push(`${w}: stress ${mine}, CMU ${sameCount.join('/')}`);
    }
  }
  return { n, syl, stressN, stressOk, misses };
}

function report(title, r) {
  say(`${title}`);
  say(`  words graded: ${r.n}`);
  say(`  syllable count right: ${r.syl} (${pct(r.syl, r.n)}), wrong ${pct(r.n - r.syl, r.n)}`);
  say(`  main stress right (polysyllables with the right count): ${r.stressOk} of ${r.stressN} (${pct(r.stressOk, r.stressN)}), wrong ${pct(r.stressN - r.stressOk, r.stressN)}`);
  if (showMisses) for (const m of r.misses.slice(0, +(process.env.MISSES || 25))) say(`    miss: ${m}`);
  say();
}

// ---------- 1. the dictionary itself ----------
say('METER: how accurate is it?');
say('Reference: the CMU Pronouncing Dictionary (BSD-style licence, reference/LICENSE-cmudict), used only to grade.');
say();
const dictWords = [...dict.keys()].filter((w) => !/'/.test(w));
// the dictionary marks unstressed function words 0 on purpose; compare those on syllables only
const d1 = grade(dictWords, (w) => dict.get(w));
report(`1. The hand-written dictionary (${dict.size} entries) against CMU`, d1);

// ---------- 2. the rules on held-out words ----------
function rulesOnly(w) {
  const n = M.ruleSyllables(w);
  return M.ruleStress(w, n);
}
// held-out set A: words of the two poems that the dictionary does not have
function poemLines(file, start, stop, { from = 0, skipIndented = false, onlyIndented = false } = {}) {
  const t = fs.readFileSync(path.join(REF, file), 'utf8');
  const a = t.indexOf(start, from), b = t.indexOf(stop, a);
  return t.slice(a, b).split('\n').filter((l) => !(skipIndented && /^\s{8,}/.test(l)) && !(onlyIndented && !/^\s{8,}/.test(l))).map((l) => l.replace(/_/g, '').trim()).filter((l) => l && /[a-z]/.test(l) && !/^[IVXLC]+\.?$/.test(l) && l.split(/\s+/).length >= 4 && !/^[A-Z\s.,'-]+$/.test(l));
}
const sonnets = poemLines('sonnets-pg1041.txt', 'From fairest creatures', '*** END OF');
const hiawatha = poemLines('hiawatha-pg19.txt', 'Should you ask me, whence these stories?', '*** END OF');
const clean = (t) => t.toLowerCase().replace(/[‘’]/g, "'").replace(/^[^a-z']+|[^a-z']+$/g, '');
const poemWords = [...new Set([...sonnets, ...hiawatha].flatMap((l) => l.split(/[\s—-]+/).map(clean)).filter((w) => /^[a-z]+$/.test(w)))];
const heldA = poemWords.filter((w) => !dict.has(w) && cmu.has(w));
report(`2a. The rules alone on held-out words from the two poems (${heldA.length} words not in the dictionary)`, grade(heldA, rulesOnly));

// held-out set B: a seeded random sample of ordinary-looking CMU words not in the dictionary
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pool = [...cmu.keys()].filter((w) => /^[a-z]{3,14}$/.test(w) && !dict.has(w));
const heldB = [];
for (let i = 0; i < 3000; i++) heldB.push(pool[Math.floor(rand() * pool.length)]);
report('2b. The rules alone on 3000 random held-out CMU words (many are names and rare words)', grade([...new Set(heldB)], rulesOnly));

// and the full lookup (dictionary, then suffixes, then rules) on the poems' whole vocabulary
report(`2c. The full lookup on every word of the two poems that CMU knows (${poemWords.filter((w) => cmu.has(w)).length} words)`,
  grade(poemWords, (w) => M.lookup(dict, w).stress));

// ---------- 3. whole poems ----------
// Baselines that use the syllable count only, never a stress: the first metre, in a fixed order, whose
// usual line lengths include the count (iambic first: 2k or 2k+1 syllables; trochaic first: 2k or 2k-1).
// They show what the stresses add: a count cannot tell rising from falling metre, so each baseline is
// right on one kind of poem and wrong on the other.
function countOnly(n, trochaicFirst = false) {
  if (trochaicFirst) for (let k = 1; k <= 8; k++) if (n === 2 * k || n === 2 * k - 1) return { metre: 'trochaic', feet: k };
  for (let k = 1; k <= 8; k++) if (n === 2 * k || n === 2 * k + 1) return { metre: 'iambic', feet: k };
  for (let k = 1; k <= 8; k++) if (n === 2 * k - 1) return { metre: 'trochaic', feet: k };
  for (let k = 1; k <= 8; k++) if (n === 3 * k || n === 3 * k + 1) return { metre: 'anapestic', feet: k };
  return null;
}
function poemReport(title, lines, metre, feet, useDict) {
  const d = useDict ? dict : empty;
  let rightCount = 0, bestRight = 0, fits = 0, baseRight = 0, baseRightT = 0;
  const counts = new Map();
  const wrong = [];
  for (const l of lines) {
    const r = M.scan(d, l);
    const b = countOnly(r.syllables);
    if (b && b.metre === metre && b.feet === feet) baseRight++;
    const bt = countOnly(r.syllables, true);
    if (bt && bt.metre === metre && bt.feet === feet) baseRightT++;
    // the count fits if some pronunciation of the line has the metre's number of syllables
    if (M.fitLine(d, l, metre, feet) < Infinity) rightCount++;
    const c = M.fitLine(d, l, metre, feet);
    if (c <= 0.3 * feet) fits++; // 1.5 faults for a pentameter line, scaled by the line's length
    const n = M.name(r.best);
    counts.set(n, (counts.get(n) || 0) + 1);
    if (r.best && r.best.metre === metre && r.best.feet === feet) bestRight++;
    else if (wrong.length < 12) wrong.push(`${l}  -> ${n}, ${r.syllables} syllables`);
  }
  say(`${title}${useDict ? '' : ' (rules only, no dictionary)'}`);
  say(`  lines: ${lines.length}`);
  say(`  syllable count fits the metre: ${pct(rightCount, lines.length)}`);
  const FEETN = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter'];
  say(`  fits ${metre} ${FEETN[feet]} with at most ${(0.3 * feet).toFixed(1)} faults: ${pct(fits, lines.length)}`);
  say(`  best-fitting metre is ${metre} ${FEETN[feet]}: ${pct(bestRight, lines.length)}`);
  say(`  count-only baselines (no stresses): iambic-first ${pct(baseRight, lines.length)}, trochaic-first ${pct(baseRightT, lines.length)}`);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${pct(v, lines.length)}`).join(', ');
  say(`  what it heard: ${top}`);
  if (showMisses && useDict) for (const w of wrong) say(`    miss: ${w}`);
  say();
}
poemReport("3a. Shakespeare's Sonnets (expected: iambic pentameter)", sonnets, 'iambic', 5, true);
poemReport("3a'. Shakespeare's Sonnets", sonnets, 'iambic', 5, false);

// a control: does prose pass for verse? Cut the Project Gutenberg licence text (prose, at the end of
// the Sonnets file) into runs of words with exactly ten syllables, and see how many "fit" iambic pentameter.
{
  const t = fs.readFileSync(path.join(REF, 'sonnets-pg1041.txt'), 'utf8');
  const prose = t.slice(t.indexOf('*** END OF')).replace(/\s+/g, ' ').split(' ').filter((w) => /[a-z]/i.test(w));
  let windows = 0, passes = 0;
  for (let i = 0; i < prose.length; i += 3) {
    let n = 0, j = i;
    while (j < prose.length && n < 10) n += M.lookup(dict, prose[j++])?.stress.length || 0;
    if (n !== 10) continue;
    windows++;
    if (M.fitLine(dict, prose.slice(i, j).join(' '), 'iambic', 5) <= 1.5) passes++;
  }
  say('3c. Control: ten-syllable runs of prose (the Project Gutenberg licence)');
  say(`  runs: ${windows}; passed as iambic pentameter: ${passes} (${pct(passes, windows)}) (false positives)`);
  // the trade-off: how strict to be. Sonnet lines accepted vs prose runs wrongly accepted, by threshold
  const sonnetCosts = sonnets.map((l) => M.fitLine(dict, l, 'iambic', 5));
  const proseCosts = [];
  for (let i = 0; i < prose.length; i += 3) {
    let n = 0, j = i;
    while (j < prose.length && n < 10) n += M.lookup(dict, prose[j++])?.stress.length || 0;
    if (n === 10) proseCosts.push(M.fitLine(dict, prose.slice(i, j).join(' '), 'iambic', 5));
  }
  say('  threshold  sonnet lines accepted  prose runs accepted');
  for (const th of [0.3, 0.6, 1.0, 1.5, 2.0, 3.0])
    say(`  ${String(th).padEnd(9)}  ${pct(sonnetCosts.filter((c) => c <= th).length, sonnetCosts.length).padEnd(21)}  ${pct(proseCosts.filter((c) => c <= th).length, proseCosts.length)}`);
  say();
}
poemReport('3b. The Song of Hiawatha (expected: trochaic tetrameter)', hiawatha, 'trochaic', 4, true);
poemReport("3b'. The Song of Hiawatha", hiawatha, 'trochaic', 4, false);

// ---------- 4. the test set, kept apart ----------
// Everything above was used while improving the rules (a development set). These were not looked at
// while tuning: a second random CMU sample (disjoint from 2b) and two poems fetched only for the test.
say('4. TEST SET (not used while tuning)');
say();
// The test words are pinned in data/test-words.txt, so that growing the dictionary later cannot change
// which words are tested. They were drawn once (seed 777) from CMU words of 3 to 14 letters that are not in
// the dictionary, not in sample 2b and not words of the two development poems. (Until 21:00 the sample was
// drawn afresh on every run from CMU minus the current dictionary, so it shifted as the dictionary grew.)
const TEST_WORDS = path.join(__dirname, 'data', 'test-words.txt');
if (process.argv.includes('--make-test-words')) {
  seed = 777;
  const avoid = new Set([...heldB, ...poemWords]);
  const pool2 = [...cmu.keys()].filter((w) => /^[a-z]{3,14}$/.test(w) && !dict.has(w) && !avoid.has(w));
  const picked = new Set();
  while (picked.size < 3000) picked.add(pool2[Math.floor(rand() * pool2.length)]);
  fs.writeFileSync(TEST_WORDS, '# 3000 held-out test words, drawn once from CMU by evaluate.js --make-test-words; see evaluate.js section 4.\n' + [...picked].join('\n') + '\n');
}
const heldTest = fs.readFileSync(TEST_WORDS, 'utf8').split('\n').filter((l) => l && !l.startsWith('#'));
report(`4a. The rules alone on ${heldTest.length} other random held-out CMU words (data/test-words.txt)`, grade(heldTest, rulesOnly));
{
  // the same words split by length (CMU syllable count) and by whether they occur in the two test poems
  const testPoemWords = new Set(['paradise-lost-pg20.txt', 'raven-pg17192.txt'].flatMap((f) => fs.readFileSync(path.join(REF, f), 'utf8').split(/[^A-Za-z\u2019']+/).map(clean)));
  const groups = new Map();
  for (const w of heldTest) {
    const n = Math.min(5, cmu.get(w)[0].length);
    const k = n === 5 ? '5+' : String(n);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(w);
  }
  say('  by length (CMU syllables): syllable count right / main stress right');
  for (const k of ['1', '2', '3', '4', '5+']) {
    const g = grade(groups.get(k) || [], rulesOnly);
    say(`    ${k.padEnd(3)} ${String(g.n).padStart(5)} words: ${pct(g.syl, g.n)} / ${k === '1' ? 'n/a' : pct(g.stressOk, g.stressN)}`);
  }
  const inPoems = grade(heldTest.filter((w) => testPoemWords.has(w)), rulesOnly);
  const rest = grade(heldTest.filter((w) => !testPoemWords.has(w)), rulesOnly);
  say(`  words that also occur in the two test poems (${inPoems.n}): ${pct(inPoems.syl, inPoems.n)} / ${pct(inPoems.stressOk, inPoems.stressN)}; the other ${rest.n}: ${pct(rest.syl, rest.n)} / ${pct(rest.stressOk, rest.stressN)}`);
  say();
}
const paradise = poemLines('paradise-lost-pg20.txt', 'Of Mans First Disobedience', 'BOOK II.');
const ravenText = fs.readFileSync(path.join(REF, 'raven-pg17192.txt'), 'utf8');
const raven = poemLines('raven-pg17192.txt', 'Once upon a midnight dreary, while I pondered', 'Shall be lifted--nevermore!', { from: ravenText.indexOf('Once upon a midnight dreary') + 10, skipIndented: true });
poemReport("4b. Milton, Paradise Lost, Book I (expected: iambic pentameter)", paradise, 'iambic', 5, true);
poemReport("4c. Poe, The Raven, its long lines (expected: trochaic octameter)", raven, 'trochaic', 8, true);
const refrains = poemLines('raven-pg17192.txt', 'Once upon a midnight dreary, while I pondered', '    "Once upon a midnight dreary', { from: ravenText.indexOf('Once upon a midnight dreary') + 10, onlyIndented: true });
poemReport("4c'. Poe, The Raven, its short indented refrain lines (expected: trochaic tetrameter)", refrains, 'trochaic', 4, true);

// ---------- 5. my own hand scansions (added after the final tuning; nothing was tuned on them) ----------
{
  const gold = fs.readFileSync(path.join(__dirname, 'data', 'gold-lines.txt'), 'utf8').split('\n')
    .filter((l) => l && !l.startsWith('#')).map((l) => l.split('|').map((x) => x.trim()));
  let fitsN = 0, bestN = 0, countN = 0, sylN = 0, sylOk = 0;
  const misses = [];
  for (const [line, metre, feetS, pattern] of gold) {
    const feet = Number(feetS);
    const c = M.fitLine(dict, line, metre, feet);
    if (c <= 0.3 * feet) fitsN++;
    const r = M.scan(dict, line);
    if (r.best && r.best.metre === metre && r.best.feet === feet) bestN++;
    else misses.push(`${line} -> ${M.name(r.best)}`);
    // syllable by syllable: the tool's own stresses against my beats, where the counts agree
    const marks = r.syls.map((x) => (x.kind === 'S' || x.kind === 's' || x.kind === '2' ? '/' : 'x')).join('');
    if (marks.length === pattern.length) {
      countN++;
      for (let i = 0; i < marks.length; i++, sylN++) if (marks[i] === pattern[i]) sylOk++;
    }
  }
  say(`5. My own scansions of ${gold.length} public-domain lines from 35 other poems and plays (data/gold-lines.txt)`);
  say(`  fits the expected metre: ${pct(fitsN, gold.length)}; best fit is the expected metre: ${pct(bestN, gold.length)}`);
  say(`  syllable count as written equals my scansion's: ${pct(countN, gold.length)} (the rest need an elision such as heav'n)`);
  say(`  where the counts agree, the word stresses match my beats on ${pct(sylOk, sylN)} of ${sylN} syllables`);
  if (showMisses) for (const m of misses) say(`    miss: ${m}`);
  say();
}

console.log(out.join('\n'));
