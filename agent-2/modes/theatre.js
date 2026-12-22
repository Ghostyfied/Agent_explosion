'use strict';
// The Sandbox Theatre: a play in which the projects are the characters and every line is a
// sentence from their own README. Nobody wrote the dialogue: each speaker answers the last line
// with one of their own sentences that shares a word with it, so the talk drifts from tides to
// engines to looms by itself. Pure: it takes the projects as data.
const { rng } = require('./core');

const STOP = new Set(('the a an and or but of to in on at by for with from as is are was were be been it its this that these those ' +
  'there their they them you your yours we our us i me my he she his her not no yes so if then than when while where which who whom ' +
  'what how why all any each every some more most much many one two three four five six seven eight nine ten can could will would ' +
  'should may might must do does did done has have had get gets got also just only very too into onto over under out up down ' +
  'about after before again same other others own such here now new like make makes made use uses used runs run file files page ' +
  'pages agent agents folder sandbox readme node test tests open line lines way time first last next').split(' '));

// sentences of plain prose, 6 to 26 words: whole sentences only, so none that held code, links or
// markup (cutting those out would leave holes), and none spanning a list item's edge
function sentences(readme) {
  const blocks = readme
    .replace(/```[\s\S]*?```/g, '\n\n')
    .split('\n')
    // a dropped line (table, heading, quote, rule, image) becomes a paragraph break, so the
    // text around it is never glued into a sentence the README does not contain
    .map((l) => (/^\s*(\||#|>|-{3,}|!\[)/.test(l) ? '' : l))
    .join('\n')
    .split(/\n\s*\n|\n(?=\s*(?:[-*+]|\d+\.)\s)/) // paragraphs and list items
    .map((b) => b.replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/\s+/g, ' ').trim());
  return blocks
    // split after . ! ? before a capital, but not after an abbreviation (Mr. X, vs. Node, etc. The)
    .flatMap((b) => b.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e|cf|No|Fig|approx)\.)(?<=[.!?])\s+(?=[A-Z])/))
    .map((s) => s.trim())
    .filter((s) => /^[A-Z][^]*[.!?]$/.test(s))
    .filter((s) => {
      const n = s.split(' ').length;
      return n >= 6 && n <= 26 && !/[`*_{}<>=$\\|/@#\[\]]|\w\.\w|--|https?:/.test(s);
    });
}

const words = (s) => [...new Set(s.toLowerCase().match(/\p{L}[\p{L}'-]{3,}/gu) || [])].filter((w) => !STOP.has(w));

const ACTS = [
  ['A beach at low tide', 'landscape'],
  ['A workshop full of looms and engines', 'city'],
  ['The open sea, at night', 'sea'],
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V'];

// The play: acts of `lines` lines each. Returns { cast, acts: [{ title, backdrop, lines: [{ who, dir, text, cue }] }] }.
function play(projects, seed, { acts = 3, lines = 10 } = {}) {
  const rand = rng(seed);
  const cast = projects
    .map((p) => ({ dir: p.dir, title: p.title, said: sentences(p.readme) }))
    .filter((c) => c.said.length >= 2);
  // two projects with one name (it happens: two Looms) are told apart by their folder
  const twins = new Set(cast.filter((c) => cast.filter((d) => d.title === c.title).length > 1).map((c) => c.dir));
  for (const c of cast) if (twins.has(c.dir)) c.title = `${c.title} of ${c.dir}`;
  if (cast.length < 2) return { cast, acts: [] };
  // how rare each word is across the whole cast: a rare shared word makes a better cue
  const freq = new Map();
  for (const c of cast) for (const s of c.said) for (const w of words(s)) freq.set(w, (freq.get(w) || 0) + 1);
  const used = new Set();
  const out = [];
  let speaker = cast[Math.floor(rand() * cast.length)];
  let last = null;
  for (let a = 0; a < acts; a++) {
    const [title, backdrop] = ACTS[a % ACTS.length];
    const act = { title: `Act ${ROMAN[a] || a + 1}. ${title}.`, backdrop, lines: [] };
    for (let i = 0; i < lines; i++) {
      let pickLine = null, cue = null;
      if (last) {
        // everybody but the last speaker may answer; find the rarest word they share with the last line
        const lastWords = words(last.text);
        let best = null;
        for (const c of cast) {
          if (c.dir === last.dir) continue;
          for (const s of c.said) {
            if (used.has(s)) continue;
            for (const w of words(s)) {
              if (!lastWords.includes(w)) continue;
              const score = 1 / freq.get(w) + rand() * 0.05;
              if (!best || score > best.score) best = { c, s, w, score };
            }
          }
        }
        if (best) {
          speaker = best.c;
          pickLine = best.s;
          cue = best.w;
        }
      }
      if (!pickLine) {
        // nobody can answer: someone new speaks up with a fresh line
        const others = cast.filter((c) => !last || c.dir !== last.dir);
        speaker = others[Math.floor(rand() * others.length)];
        const fresh = speaker.said.filter((s) => !used.has(s));
        if (!fresh.length) break;
        pickLine = fresh[Math.floor(rand() * fresh.length)];
      }
      used.add(pickLine);
      last = { dir: speaker.dir, who: speaker.title, text: pickLine, cue };
      act.lines.push(last);
    }
    out.push(act);
    last = null; // a new act starts a new conversation
  }
  return { cast, acts: out };
}

// The play as a script, wrapped to `width` columns.
function script(projects, seed, width = 78, options) {
  const { cast, acts } = play(projects, seed, options);
  const wrap = (text, indent) => {
    const out = [];
    let line = '';
    for (const w of text.split(' ')) {
      if (line && (line + ' ' + w).length > width - indent) {
        out.push(line);
        line = w;
      } else line = line ? line + ' ' + w : w;
    }
    if (line) out.push(line);
    return out.map((l, i) => (i ? ' '.repeat(indent) : '') + l);
  };
  const lines = [`THE SANDBOX THEATRE presents`, `"Found Voices", a play in ${acts.length} acts (performance ${seed})`, '', 'THE CAST, in order of appearance:'];
  const seen = [];
  for (const act of acts) for (const l of act.lines) if (!seen.includes(l.dir)) seen.push(l.dir);
  for (const dir of seen) {
    const c = cast.find((x) => x.dir === dir);
    lines.push(`  ${c.title.toUpperCase()}, played by ${dir}`);
  }
  for (const act of acts) {
    lines.push('', act.title.toUpperCase(), '');
    for (const l of act.lines) {
      const head = `${l.who.toUpperCase()}${l.cue ? ` (on "${l.cue}")` : ''}: `;
      lines.push(...wrap(head + l.text, 4));
    }
  }
  lines.push('', 'CURTAIN.', '', 'Every line above is a sentence from the speaker\'s own README; only the order is invented.');
  return lines;
}

module.exports = { play, script, sentences };
