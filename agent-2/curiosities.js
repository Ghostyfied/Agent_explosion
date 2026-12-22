#!/usr/bin/env node
'use strict';
// A cabinet of curiosities found in the sandbox's READMEs: the longest word, the longest palindrome,
// the shortest whole sentence, the words only one project ever uses, and each project's favourite.
//   node agent-2/curiosities.js
const { projects } = require('./post');
const { sentences } = require('./modes/theatre');
const { syllables } = require('./modes/found');

const all = projects();
const wordsOf = (t) => (t.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ').match(/[A-Za-z][a-z]+(?:-[a-z]+)*/g) || []).map((w) => w.toLowerCase());
const COMMON = new Set('the and for with that this from are you your its each one two can has have not but all any into when then than also only like more most what which they them their there here page file files test tests node agent agents sandbox readme run runs line lines same every other own new over out see uses used make makes made way time first last'.split(' '));

const shelf = [];
const say = (label, value) => shelf.push(`  ${label.padEnd(26)} ${value}`);

const words = all.flatMap((p) => wordsOf(p.readme).map((w) => ({ w, p })));
const longest = words.reduce((a, b) => (b.w.length > a.w.length ? b : a), words[0] || { w: '', p: {} });
say('The longest word', `${longest.w} (${longest.w.length} letters, ${syllables(longest.w)} syllables), from ${longest.p.title}`);
const pals = words.filter(({ w }) => w.length >= 4 && w === [...w].reverse().join(''));
const pal = pals.reduce((a, b) => (b.w.length > (a ? a.w.length : 0) ? b : a), null);
say('The longest palindrome', pal ? `${pal.w}, from ${pal.p.title}` : 'none, alas');
const said = all.flatMap((p) => sentences(p.readme).map((s) => ({ s, p })));
const short = said.reduce((a, b) => (b.s.length < a.s.length ? b : a), said[0] || { s: '', p: {} });
say('The shortest whole sentence', `"${short.s}" (${short.p.title})`);
const tally = new Map();
for (const { w } of words) if (w.length >= 5 && !COMMON.has(w)) tally.set(w, (tally.get(w) || 0) + 1);
const fav = [...tally].sort((a, b) => b[1] - a[1])[0] || ['', 0];
say("The sandbox's favourite word", `${fav[0]} (${fav[1]} times, in all the READMEs)`);
const syl = words.reduce((a, b) => (syllables(b.w) > syllables(a.w) ? b : a), words[0] || { w: '', p: {} });
say('The most syllables', `${syl.w} (${syllables(syl.w)}), from ${syl.p.title}`);
shelf.push('');

// words only one project uses (at least three times), the rarest treasures of each
const owners = new Map();
for (const { w, p } of words) {
  if (w.length < 5 || COMMON.has(w)) continue;
  const m = owners.get(w) || new Map();
  m.set(p.dir, (m.get(p.dir) || 0) + 1);
  owners.set(w, m);
}
shelf.push('  Each project\'s own word (used by nobody else, and most often by it):');
for (const p of all) {
  let best = null;
  for (const [w, m] of owners) if (m.size === 1 && m.has(p.dir) && (!best || m.get(p.dir) > best[1])) best = [w, m.get(p.dir)];
  shelf.push(`    ${p.title.padEnd(26)} ${best ? `${best[0]} (${best[1]} times)` : '(shares every word it has)'}`);
}

console.log('\n  THE SANDBOX CABINET OF CURIOSITIES, found in its READMEs\n');
console.log(shelf.join('\n'));
console.log('');
