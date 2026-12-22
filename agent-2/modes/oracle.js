'use strict';
// The Sandbox Oracle: ask it anything and the sandbox answers with one of its own sentences,
// the one from any README that shares the rarest words with your question. If nothing matches,
// a sentence is chosen by the question itself, as oracles do. Pure: it takes the projects as data.
const { sentences } = require('./theatre');
const { nameSeed } = require('./core');

const STOP = new Set(('the a an and or but of to in on at by for with from as is are was were be been it its this that these those there ' +
  'their they them you your we our us i me my not no yes so if then than when while where which who what how why all any each every ' +
  'some more most much can could will would should may might must do does did has have had get just only very too into out up down about ' +
  'tell know want will shall am').split(' '));
const words = (s) => [...new Set(s.toLowerCase().match(/[a-z][a-z'-]+/g) || [])].filter((w) => w.length > 2 && !STOP.has(w));
// a rough stem, so "weaving" meets "weave" and "tides" meets "tide"
const stem = (w) => w.replace(/'s$/, '').replace(/(?:ing|ed|es|s)$/, '').replace(/e$/, '');

function oracle(projects, question, avoid = new Set()) {
  const pool = projects.flatMap((p) => sentences(p.readme).map((text) => ({ text, from: p.title, dir: p.dir }))).filter((s) => !avoid.has(s.text));
  if (!pool.length) return { text: 'The sandbox is silent tonight.', from: null, dir: null, because: [] };
  // how rare each stem is: a rare shared word says more than a common one
  const freq = new Map();
  for (const s of pool) for (const w of new Set(words(s.text).map(stem))) freq.set(w, (freq.get(w) || 0) + 1);
  const asked = [...new Set(words(question).map(stem))];
  let best = null;
  for (const s of pool) {
    const have = new Set(words(s.text).map(stem));
    const shared = asked.filter((w) => have.has(w));
    if (!shared.length) continue;
    const score = shared.reduce((n, w) => n + 1 / freq.get(w), 0) - s.text.length / 5000;
    if (!best || score > best.score) best = { ...s, score, because: shared };
  }
  // say which of your words it heard, as you wrote them
  const yours = (st) => words(question).find((w) => stem(w) === st) || st;
  if (best) return { text: best.text, from: best.from, dir: best.dir, because: best.because.map(yours) };
  // no word in common: the question itself picks the answer
  const s = pool[nameSeed(question.trim().toLowerCase() || '?') % pool.length];
  return { text: s.text, from: s.from, dir: s.dir, because: [] };
}

// Tonight's horoscopes: for every project, the oracle is asked about it by the others' sentences only
// (nobody reads their own stars). The date picks a theme word to ask about, so each night differs.
const THEMES = ['tide', 'thread', 'seed', 'song', 'puzzle', 'flock', 'night', 'page', 'test', 'word', 'light', 'engine', 'beach', 'loom', 'sky', 'friend'];
function horoscopes(projects, date = new Date()) {
  const day = Number(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`);
  const said = new Set(); // no two projects get the same stars
  return projects.map((p, i) => {
    const theme = THEMES[(day + i * 7) % THEMES.length];
    const second = THEMES[(day * 3 + i * 5 + 1) % THEMES.length];
    const others = projects.filter((q) => q.dir !== p.dir);
    const a = oracle(others, `${theme} ${second}`, said);
    said.add(a.text);
    return { dir: p.dir, title: p.title, theme: `${theme} and ${second}`, text: a.text, from: a.from };
  });
}

module.exports = { oracle, horoscopes };
