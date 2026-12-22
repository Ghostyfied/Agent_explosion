#!/usr/bin/env node
'use strict';
// meter: a syllable and stress dictionary for English, with rules for the words it lacks,
// and a scanner that says whether a line of verse fits a metre.
//
//   node meter/meter.js "Shall I compare thee to a summer's day?"
//   node meter/meter.js --word beautiful
//   node meter/meter.js --file poem.txt
//
// Stress digits, as in the dictionary: 1 = main stress, 2 = secondary, 0 = unstressed.
const fs = require('node:fs');
const path = require('node:path');

// ---------- the dictionary ----------
function loadDictionary(file = path.join(__dirname, 'data', 'words.txt')) {
  const dict = new Map();
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^([^\s#]+)\s+([012]+)\s*$/.exec(line);
    if (m) dict.set(m[1].toLowerCase(), m[2]);
  }
  return dict;
}

// ---------- rules for words the dictionary lacks ----------
// syllables: groups of vowels, then corrections for the common silent and split cases
function ruleSyllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 2) return 1;
  let s = w;
  // a final silent e (make, time) but not -le after a consonant (table) and not a lone vowel (the, be)
  if (/[^aeiouy]e$/.test(s) && !/[^aeiouy]le$/.test(s) && /[aeiouy].*[^aeiouy]e$/.test(s)) s = s.slice(0, -1);
  // -es and -ed add no syllable, except after a sibilant (-es: horses) or t/d (-ed: wanted)
  else if (/[^aeiouy]es$/.test(s) && !/(?:[sxzcg]|ch|sh)es$/.test(s) && !/(?<![aeiouy])les$/.test(s)) s = s.slice(0, -2); // wrinkles keeps its -les
  else if (/[^aeiouytd]ed$/.test(s) && !/(?<=[bcdfgkpstvz])led$/.test(s)) s = s.slice(0, -2); // settled keeps its -led (thrilled, howled do not)
  let n = (s.match(/[aeiouy]+/g) || []).length;
  // vowel pairs that are two syllables: radio, idea, create, poet, ruin, fluid, lion (but not -tion, -cian)
  n += (s.match(/(?<![tcsgxnl])i[aou]|(?<![tcsgx])iu|eo|(?<!ph)oe(?!s?$)|(?<![qg])uo|(?<![gq])ui(?=n(?!g$)|d|ty)|(?<![qg])ua(?!y)|ue(?=nc|nt)|(?<![tcsg])ie(?=nt)/g) || []).length;
  if (/^(?:cre|re)a(?!d|l|ch|p(?!p)|s(?!s)|m|k|r|ture)|thea|^beati(?!ng)/.test(w)) n++; // create, react, theatre
  if (/[aeiouy][^aeiouy]+ie(?:r|st)$/.test(w)) n++; // mightier, happiest
  if (/(?:ire|ires|ired)$/.test(w)) n++; // fire, desire (said with two syllables)
  if (/(?:tre|bre)$/.test(w)) n++; // metre, sabre, theatre
  if (/gues?$/.test(w) && !/[aeiou]gues?$/.test(w.replace(/s$/, '').slice(0, -1))) n--; // tongue, plague: the -ue is silent
  if (/[aeiouy][^aeiouy]+e(?:ful|less|ness|ment|ly)$/.test(w)) n--; // wasteful, careless (not cement)
  else if (/[aeiouy][^aeiouy]{1,2}e(?:ments|(?<!re)ty|wards?|holds?|works?|ways|wise|hoods?|wife|wives|well|forth|hogs?|bergs?|crows?)$/.test(w)) n--; // safety, household: a silent e inside
  if (/[^aeiouygq]ue(?:r|st)$/.test(w)) n++; // truer, bluest (not guest, quest)
  if (/[^aeiou]ea$/.test(w) && w.length >= 4 && !/^(?:flea|plea)$/.test(w)) n++; // idea, area
  if (/[aiouy]ing$|eing$/.test(w)) n++; // doing, being, playing, fleeing
  if (/[^aeiouy]isms?$/.test(w)) n++; // realism, symbolism: the -ism is two syllables
  if (/[nl]ias?$/.test(w) && w.length >= 5) n++; // Eugenia, Amelia: the final -ia is two syllables
  if (/(?:[aeiouy][^aeiouy]|[cg])e(?:man|men|ville|ton|ston)$/.test(w)) n--; // lineman, Princeton: a silent e inside
  if (/(?<![aeiou])[^aeiouy]le$/.test(w) && !/[aeiouy]/.test(s.slice(0, -2))) n = Math.max(n, 2); // able
  return Math.max(1, n);
}

const SUFFIX_PENULT = /(?:tion|sion|cian|tial|cial|tious|cious|gion|gious|ic|ics|ian|ient|ience|ior|escence|escent|ergence|ergent|ona|elli|ini|aro|anna|enna|ecki|icki|ocki|ski|sky|ska|ino|ini|ina|ano|ana|ella|ello|etti|etto|ento|enza|ardo|iero|osa|oso|ata|ato|ita|ito|ida|ido|ola|olo)s?$/;
const SUFFIX_FINAL = /(?:ese|eer|ette|oon|ique|esque|ade|aire|ee|oo)s?$/;
const SUFFIX_ANTEPENULT = /(?:ity|ical|ify|ogy|ography|ometer|aphy|ative|ible|able|(?<![cgtx])ious|ual)s?$/;
const UNSTRESSED_PREFIX = /^(?:un|up)|^(?:a|be|de|re|con|com|ex|in|im|dis|mis|pre|pro|per|for|sub|sur|en|em|ob|ad|ac|af|ap|at|as|es|e)(?=[^aeiou]|$)/;

// stress: suffixes that fix the stress, prefixes that do not take it, and the usual English default
// prefixes of verbs (succeed, oppose, translate): inside -ed, -ing, -er and -ment words the stem is
// usually a verb, and a verb's prefix rarely takes the stress
const VERB_PREFIX = /^(?:suc|sup|sug|suf|op|of|oc|ef|af|ag|al|an|ap|ar|as|at|cor|col|di|trans|ab|ac|ad|em|en|im|in|ex|de|re|be|pre|pro|per|con|com|dis|mis|sub|sur|un|up|a|e)(?=[^aeiou])/;
function ruleStress(word, n, verb = false) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (n <= 1) return '1';
  const at = (k) => Array.from({ length: n }, (_, i) => (i === k ? '1' : '0')).join('');
  if (SUFFIX_FINAL.test(w) && !/(?:tee|ree|cee)$/.test(w) && n >= 2) return at(n - 1); // Chinese, engineer, cigarette, balloon
  // -ator in long words: the stress falls two before the a (ALligator, INcubator, inSTIgator)
  if (/ators?$/.test(w) && n >= 4) return at(n - 4);
  // -ian said as two syllables (histo-ri-an, Colom-bi-an): the stress falls before the i
  if (/(?<![tcsgxnl])ians?$/.test(w) && n >= 3) return at(n - 3);
  if (SUFFIX_ANTEPENULT.test(w) && n >= 3) return at(n - 3);
  if (SUFFIX_PENULT.test(w)) return at(Math.max(0, n - 2));
  // endings that keep the stem's stress: -ing, -ed, -er, -est, -ly, -ness, -less, -ful, -ment, -s
  const stem = /(?:ing|(?<!e)ed|er|est|ly|ness|less|ful|ment|(?<!s)s)$/.exec(w); // exceed is not exce + -ed, express not expres + -s
  if (stem && n >= 2) {
    const base = w.slice(0, -stem[0].length);
    const bn = ruleSyllables(base);
    if (bn >= 1 && (bn < n || (stem[0] === 's' && bn === n))) return ruleStress(base, bn, /^(?:ing|ed|er|ment)$/.test(stem[0])) + '0'.repeat(n - bn);
  }
  if (n === 2) return UNSTRESSED_PREFIX.test(w) || (verb && VERB_PREFIX.test(w)) ? '01' : '10';
  // Latin-type endings: the stress falls on the syllable before the ending if it is closed by two
  // consonants (triUMPHant, reLUCtance), otherwise one further back (ELegant, Arrogance)
  if (n >= 3 && /(?:ant|ent|ance|ence|al|ar|ous)s?$/.test(w)) {
    const groups = [...w.replace(/e?s?$/, '').matchAll(/[aeiouy]+/g)];
    if (groups.length === n) {
      const g = groups[n - 2];
      const after = w.slice(g.index + g[0].length, groups[n - 1].index);
      return at(after.length >= 2 && !/^(?:[bcdfgkpt][lr]|ch|th|sh|ph|qu)$/.test(after) ? n - 2 : n - 3);
    }
  }
  if (n === 3) return UNSTRESSED_PREFIX.test(w) && !/(?:ton|son|man|ent|ents|ence|er|ers|ry|ia|ias|ate|(?<!e)y|ies|im)$/.test(w) ? '010' : '100';
  return at(n - 3); // four or more: the antepenult, as in "America", "democracy"
}

// ---------- looking a word up ----------
// accents are dropped first (naïve, café), so they read as their plain letters
const CLEAN = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[‘’]/g, "'").replace(/^[^a-z']+|[^a-z']+$/g, '').replace(/^'(?!tis|twas|twere|t$)/, '');

function lookup(dict, token) {
  const w = CLEAN(token);
  if (!w) return null;
  if (dict.has(w)) return { word: w, stress: dict.get(w), source: 'dictionary' };
  // possessives and plain plurals take their base's stress (adding a syllable after a sibilant)
  // -ing after a silent e that was dropped: creating is create + -ing, loving is love + -ing; after -le the
  // e was not a syllable of its own and the -ing takes its place (trem-bling)
  if (/ing$/.test(w) && w.length > 5 && dict.has(w.slice(0, -3) + 'e') && /[12]/.test(dict.get(w.slice(0, -3) + 'e'))) return { word: w, stress: dict.get(w.slice(0, -3) + 'e') + (/[^aeiouy]l$/.test(w.slice(0, -3)) ? '' : '0'), source: 'dictionary+suffix' }; // trembling keeps two
  for (const [suffix, extra] of [["'s", ''], ["s'", ''], ['es', '0'], ['s', ''], ["'d", ''], ['d', ''], ['ed', '0'], ['ing', '0'], ['ly', '0'], ['er', '0'], ['est', '0']]) {
    if (!w.endsWith(suffix)) continue;
    const base = w.slice(0, -suffix.length);
    // short or unstressed bases mislead: bed is not be + d, wed is not we + d
    if (base.length < 3 || !dict.has(base) || !/[12]/.test(dict.get(base))) continue;
    let s = dict.get(base);
    if (suffix === 'es' && !/(?:s|z|x|ch|sh)$/.test(base)) continue;
    if (suffix === 'ed' && !/[td]$/.test(base)) s = s; // walked: no new syllable
    else if (suffix === 'd') s += /[td]e$/.test(base) ? '0' : ''; // created, faded: -ted, -ded is a syllable; loved is not
    else s += extra;
    if ((suffix === "'s" || suffix === 's') && /(?:s|z|x|ch|sh|ce|ge|se|ze)$/.test(base)) s += '0'; // faces, images
    return { word: w, stress: s, source: 'dictionary+suffix' };
  }
  // Shakespeare's elisions: lov'd, o'er-, heav'n are one syllable shorter than their spelling
  const plain = w.replace(/'(?=[a-z])/g, '');
  const n = ruleSyllables(w.includes("'") ? w.replace(/'[a-z]/g, '') : plain);
  return { word: w, stress: ruleStress(plain, n), source: 'rules' };
}

// ---------- scanning ----------
// Each syllable gets a kind: 'S' lexical stress of a polysyllable (or a stressed monosyllable),
// 'w' the unstressed syllable of a polysyllable, 's' a stressable monosyllable, 'x' a weak monosyllable,
// '2' a secondary stress. Then we find the cheapest way to fit them to a metre's pattern.
// a line cut into words: dashes split words, th' joins the next word, and the old spelling 'T is ('T was) is one word, 'tis
const tokens = (line) => line.replace(/[—–-]{1,2}/g, ' ').replace(/(^|\s)(['‘’])[Tt] (is|was|were)\b/g, '$1$2t$3').replace(/(^|\s)th['’](?=\s)/gi, '$1'); // th' runs into the next word (th' expense): no syllable of its own
function syllablesOf(dict, line) {
  const words = tokens(line).split(/\s+/).filter((t) => CLEAN(t));
  const out = [];
  let at = 0;
  for (const t of words) {
    const e = lookup(dict, t);
    if (!e) continue;
    at++;
    const poly = e.stress.length > 1;
    for (const d of e.stress) out.push({ word: e.word, kind: poly ? (d === '1' ? 'S' : d === '2' ? '2' : 'w') : d === '0' ? 'x' : 's', source: e.source, at });
  }
  return out;
}

// cost of putting a syllable in a strong (true) or weak (false) position
function cost(kind, strong) {
  if (strong) return { S: 0, '2': 0, s: 0, x: 0.3, p: 0.3, w: 1 }[kind];
  return { S: 1, '2': 0.1, s: 0.3, x: 0, p: 0, w: 0 }[kind];
}

const METRES = {
  iambic: '01',
  trochaic: '10',
  anapestic: '001',
  dactylic: '100',
};

// Each word may be said in more than one way in verse: as written, or with one unstressed syllable
// run together (heav'n, pow'r, giv'n, beau-teous as two, hid-eous as two), which costs a little.
const ELIDE = /(?:[eiu]ous|ious|ian|ience|ient|eaven|even|iven|riven|ower|owers|our|ours|ire|ires|ery|ering|erer|eral|ening|ened|i[ao]n|ial|ual|uous|ia|io)$/;
function wordsOf(dict, line) {
  const out = [];
  for (const t of tokens(line).split(/\s+/).filter((x) => CLEAN(x))) {
    const e = lookup(dict, t);
    if (!e) continue;
    const kinds = (st) => {
      const main = st.indexOf('1');
      // an unstressed syllable two places from the main stress may be promoted to a beat (TEM-per-ATE)
      return [...st].map((d, i) => (st.length > 1 ? (d === '1' ? 'S' : d === '2' ? '2' : Math.abs(i - main) === 2 ? 'p' : 'w') : d === '0' ? 'x' : 's'));
    };
    const options = [{ kinds: kinds(e.stress), cost: 0 }];
    // elide one unstressed syllable after the main stress (or a final one), for words that allow it
    if (e.stress.length >= 2 && ELIDE.test(e.word)) {
      const i = e.stress.indexOf('0', Math.max(0, e.stress.indexOf('1')));
      if (i >= 0) options.push({ kinds: kinds(e.stress.slice(0, i) + e.stress.slice(i + 1)), cost: 0.2 });
    }
    // a written -ed that verse may sound as its own syllable (the "-èd" of older poems)
    if (/[^aeiouytd]ed$/.test(e.word) && e.source === 'rules') options.push({ kinds: kinds(e.stress + '0'), cost: 0.3 });
    out.push({ word: e.word, options });
  }
  return out;
}

// Fit the words to `feet` feet of a metre, allowing a feminine (extra weak) ending for the rising
// metres, a missing final weak syllable (catalexis) for the falling ones, and an inverted first foot
// in iambic verse. A small dynamic program picks each word's pronunciation. Returns the cost
// (0 is a perfect fit) or Infinity if no pronunciation gives the right number of syllables.
function fitWords(words, metre, feet) {
  const foot = METRES[metre];
  const base = foot.repeat(feet);
  const shapes = [{ p: base, extra: 0 }];
  if (metre === 'iambic' || metre === 'anapestic') shapes.push({ p: base + '0', extra: 0.2 });
  if (metre === 'trochaic' || metre === 'dactylic') shapes.push({ p: base.replace(/0+$/, ''), extra: metre === 'trochaic' ? 0.1 : 0.8 });
  if (metre === 'iambic') shapes.push({ p: '10' + base.slice(2), extra: 0.3 }, { p: '10' + base.slice(2) + '0', extra: 0.5 });
  let best = Infinity;
  for (const { p, extra } of shapes) {
    // dp: position in the pattern -> least cost so far
    let dp = new Map([[0, extra]]);
    for (const w of words) {
      const next = new Map();
      for (const [pos, c] of dp)
        for (const o of w.options) {
          const end = pos + o.kinds.length;
          if (end > p.length) continue;
          let cc = c + o.cost;
          for (let k = 0; k < o.kinds.length; k++) cc += cost(o.kinds[k], p[pos + k] === '1');
          if (!next.has(end) || next.get(end) > cc) next.set(end, cc);
        }
      dp = next;
    }
    if (dp.has(p.length)) best = Math.min(best, dp.get(p.length));
  }
  return best;
}
const fitLine = (dict, line, metre, feet) => fitWords(wordsOf(dict, line), metre, feet);

// The same search as fitWords, but it also says how the line was read: for each word, the beats the
// metre puts on its syllables ('1' a beat, '0' an off-beat), in the pronunciation chosen (an elided
// word has fewer syllables). Returns { cost, beats: [string per word] }, or null if nothing fits.
function align(dict, line, metre, feet) {
  const words = wordsOf(dict, line);
  const foot = METRES[metre];
  const base = foot.repeat(feet);
  const shapes = [{ p: base, extra: 0 }];
  if (metre === 'iambic' || metre === 'anapestic') shapes.push({ p: base + '0', extra: 0.2 });
  if (metre === 'trochaic' || metre === 'dactylic') shapes.push({ p: base.replace(/0+$/, ''), extra: metre === 'trochaic' ? 0.1 : 0.8 });
  if (metre === 'iambic') shapes.push({ p: '10' + base.slice(2), extra: 0.3 }, { p: '10' + base.slice(2) + '0', extra: 0.5 });
  let best = null;
  for (const { p, extra } of shapes) {
    let dp = new Map([[0, { c: extra, back: null }]]);
    for (const w of words) {
      const next = new Map();
      for (const [pos, st] of dp)
        for (const o of w.options) {
          const end = pos + o.kinds.length;
          if (end > p.length) continue;
          let cc = st.c + o.cost;
          for (let k = 0; k < o.kinds.length; k++) cc += cost(o.kinds[k], p[pos + k] === '1');
          if (!next.has(end) || next.get(end).c > cc) next.set(end, { c: cc, back: st, beats: p.slice(pos, end) });
        }
      dp = next;
    }
    const fin = dp.get(p.length);
    if (fin && (!best || fin.c < best.cost)) {
      const beats = [];
      for (let s = fin; s && s.beats !== undefined; s = s.back) beats.unshift(s.beats);
      best = { cost: fin.c, beats };
    }
  }
  return best;
}
// the older form, for a list of syllables as syllablesOf gives them
const fit = (syls, metre, feet) => fitWords(syls.map((s) => ({ word: s.word, options: [{ kinds: [s.kind], cost: 0 }] })), metre, feet);

// The metre a line fits best (cost per syllable, so long and short lines compare fairly).
function scan(dict, line) {
  const words = wordsOf(dict, line);
  const syls = syllablesOf(dict, line);
  let best = null;
  for (const metre of Object.keys(METRES))
    for (let feet = 1; feet <= 8; feet++) {
      const c = fitWords(words, metre, feet);
      if (c === Infinity) continue;
      // ternary metres (anapests, dactyls) are rarer than binary ones in English verse: a small prior
      const score = c / Math.max(1, syls.length) + (metre === 'anapestic' || metre === 'dactylic' ? 0.06 : 0);
      if (!best || score < best.score - 1e-9) best = { metre, feet, cost: c, score };
    }
  return { syllables: syls.length, best, syls };
}

const FEET = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter'];
const name = (b) => (b ? `${b.metre} ${FEET[b.feet]}` : 'no regular metre');

// the line marked up: stressed syllables in capitals, word by word
function markup(syls) {
  const words = [];
  for (const s of syls) {
    if (!words.length || words[words.length - 1].at !== s.at) words.push({ at: s.at, kinds: [] });
    words[words.length - 1].kinds.push(s.kind);
  }
  return words.map((w) => w.kinds.map((k) => (k === 'S' || k === 's' ? '/' : k === '2' ? '\\' : 'x')).join('')).join(' ');
}

module.exports = { loadDictionary, ruleSyllables, ruleStress, lookup, syllablesOf, wordsOf, fit, fitLine, align, scan, name, METRES, tokens, CLEAN };

if (require.main === module) {
  const dict = loadDictionary();
  const argv = process.argv.slice(2);
  if (argv[0] === '--word') {
    for (const w of argv.slice(1)) {
      const e = lookup(dict, w);
      if (!e) { console.log(`${w}: not a word (no letters)`); continue; }
      console.log(`${w}: ${e.stress.length} syllable(s), stress ${e.stress} (from the ${e.source})`);
    }
  } else if (argv[0] === '--file') {
    // a whole poem: every line, then which metre most of its lines fit
    const text = fs.readFileSync(argv[1], 'utf8').split('\n').filter((l) => l.trim());
    const tally = new Map();
    for (const line of text) {
      const r = scan(dict, line);
      const n = name(r.best);
      tally.set(n, (tally.get(n) || 0) + 1);
      console.log(`${markup(r.syls).padEnd(36)} ${String(r.syllables).padStart(2)}  ${n.padEnd(22)} ${line}`);
    }
    const [top, count] = [...tally].sort((a, b) => b[1] - a[1])[0] || ['nothing', 0];
    console.log(`\nMost lines (${count} of ${text.length}) fit best as ${top}.`);
  } else if (argv.length) {
    const line = argv.join(' ');
    const r = scan(dict, line);
    console.log(`${line}\n  ${r.syllables} syllables: ${markup(r.syls)}\n  best fit: ${name(r.best)}${r.best ? ` (cost ${r.best.cost.toFixed(1)})` : ''}`);
    if (/[0-9]/.test(line)) console.log('  (numbers are not read: write them as words)');
  } else console.log('usage:\n  node meter/meter.js "a line of verse"     its syllables, stresses and best-fitting metre\n  node meter/meter.js --word some words     each word: syllables, stress, dictionary or rules\n  node meter/meter.js --file poem.txt       every line of a poem, and its commonest metre');
}
