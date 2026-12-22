'use strict';
// Found poetry: haiku cut from real prose. The words are the writer's own, in their own order;
// only the cuts are chosen, so that the three lines have 5, 7 and 5 syllables.

// An English syllable estimate: vowel groups, minus a silent final e, plus a few fixes.
const EXCEPTIONS = {
  the: 1, a: 1, every: 3, everything: 4, being: 2, idea: 3, area: 3, poem: 2, quiet: 2, science: 2,
  create: 2, created: 3, creates: 2, real: 1, really: 2, people: 2, little: 2, table: 2, simple: 2,
  single: 2, middle: 2, puzzle: 2, puzzles: 2, circle: 2, cycle: 2, title: 2, terminal: 3, engine: 2,
  engines: 2, agent: 2, agents: 2, orrery: 3, pebble: 2, ledger: 2, damask: 2, picross: 2, nonogram: 3,
  nonograms: 3, asciiverse: 4, ascii: 2, browser: 2, javascript: 3, node: 1, html: 4, svg: 3, wav: 1,
  file: 1, files: 1, line: 1, lines: 1, time: 1, tide: 1, tides: 1, one: 1, once: 1, rhythm: 2, rhythms: 2,
  fire: 1, hour: 1, our: 1, through: 1, though: 1, whole: 1, while: 1, where: 1, there: 1, here: 1,
  are: 1, were: 1, more: 1, before: 2, have: 1, give: 1, live: 1, move: 1, some: 1, come: 1, done: 1,
  gone: 1, none: 1, sure: 1, those: 1, these: 1, else: 1, side: 1, made: 1, make: 1, takes: 1, makes: 1,
  uses: 2, used: 1, beautiful: 3, language: 2, languages: 3, unique: 2, cache: 1, caches: 2, readme: 2, readmes: 2, hundred: 2, hundreds: 2, maybe: 2, theatre: 3, theater: 3, seeing: 2, react: 2, reacts: 2, fluid: 2, poetry: 3, naive: 2, loom: 1, looms: 1, weave: 1, weaves: 1, woven: 2, seed: 1, seeds: 1,
  beach: 1, shells: 1, flock: 1, falcon: 2, starling: 2, starlings: 2, boids: 1, crossword: 2,
};

function syllables(word) {
  // a hyphenated word counts as its parts
  if (/[a-z]-[a-z]/i.test(word)) return word.split('-').reduce((n, part) => n + syllables(part), 0);
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (Object.hasOwn(EXCEPTIONS, w)) return EXCEPTIONS[w];
  if (w.length <= 3) return 1;
  let s = w
    // silent endings: a final e, and -es or -ed that add no syllable (but watches, wanted keep theirs)
    .replace(/(?:[^laeiouyszxhgc]es|[^laeiouytd]ed|[^laeiouy]e)$/, (m) => m[0])
    .replace(/^y/, '');
  let n = (s.match(/[aeiouy]{1,2}/g) || []).length;
  if (/[aiouy]ing$|[^e]eing$/.test(w)) n++; // doing, being: the vowel and -ing are two (not seeing)
  if (/[^aeiouy]ely$/.test(w)) n--; // barely, lovely: the e is silent
  if (/(?<![tcsgxh])i[ao]|eo/.test(w)) n++; // radio, video (but not nation, special, region)
  return Math.max(1, n);
}

// The README's prose: no code, tables, headings, links' addresses or inline code.
function prose(markdown) {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .split('\n')
    .filter((l) => !/^\s*(\||#|>|-{3,}|!\[)/.test(l))
    .join('\n')
    .replace(/`[^`]*`/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_]/g, '')
    .replace(/https?:\/\/\S+/g, ' ');
}

// Plain words only: letters, apostrophes and hyphens; no numbers, paths or code-ish tokens.
function phrases(text) {
  return text
    .split(/[.!?;:()\n]+/)
    .map((s) => s.split(/\s+/).map((w) => w.replace(/^[,"'“”‘’-]+|[,"'“”‘’-]+$/g, '')).filter(Boolean))
    .map((ws) => {
      // break a sentence where a non-plain token sits, keeping the plain runs
      const runs = [[]];
      for (const w of ws) {
        // a plain word has a vowel and is not an abbreviation like vm or js
        const plain = /^[A-Za-z][A-Za-z'’-]*$/.test(w) && w.length < 16 && /[aeiouy]/i.test(w) && (w.length > 2 || /^(a|i|an|as|at|be|by|do|go|he|if|in|is|it|me|my|no|of|on|or|so|to|up|us|we)$/i.test(w));
        if (plain) runs[runs.length - 1].push(w);
        else runs.push([]);
      }
      return runs;
    })
    .flat()
    .filter((r) => r.length >= 2);
}

// Every run of consecutive words with exactly n syllables that does not end on a weak word,
// with a score: cuts at the phrase's own edges read most naturally.
const WEAK_END = new Set(['the', 'a', 'an', 'of', 'to', 'and', 'or', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'its', 'their', 'your', 'is', 'that', 'as', 'but', 'it', 'if', 'than', 'into', 'each', 'every', 'which', 'whose', 'are', 'be', 'can', 'so', 'not', 'no', 'one']);
const WEAK_START = new Set(['it', 'its', 'is', 'are', 'of', 'than', 's', 'that', 'was', 'be', 'been', 'which', 'whose']);
function runsOf(phrase, n) {
  const out = [];
  for (let i = 0; i < phrase.length; i++) {
    if (WEAK_START.has(phrase[i].toLowerCase())) continue;
    let sum = 0;
    for (let j = i; j < phrase.length && sum < n; j++) {
      sum += syllables(phrase[j]);
      if (sum === n && !WEAK_END.has(phrase[j].toLowerCase()))
        out.push({ text: phrase.slice(i, j + 1).join(' '), score: (i === 0 ? 2 : 0) + (j === phrase.length - 1 ? 2 : 0) });
    }
  }
  return out;
}

// A haiku from a text, chosen by rand; null if the text has no fitting runs.
function foundHaiku(text, rand) {
  const ps = phrases(prose(text));
  // keep the most natural cuts: the best-scored half of each list
  const best = (runs) => {
    const sorted = runs.sort((a, b) => b.score - a.score);
    const top = sorted.filter((r) => r.score >= (sorted[0] ? sorted[0].score : 0) - 2);
    return [...new Set(top.map((r) => r.text))];
  };
  const fives = best(ps.flatMap((p) => runsOf(p, 5)));
  const sevens = best(ps.flatMap((p) => runsOf(p, 7)));
  if (fives.length < 2 || !sevens.length) return null;
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const a = pick(fives);
  let c = pick(fives);
  for (let k = 0; k < 5 && c === a; k++) c = pick(fives);
  return [a, pick(sevens), c].map((l) => l.toLowerCase());
}

module.exports = { syllables, foundHaiku, prose, phrases, runsOf };
