'use strict';
// The Sandbox Post Office: every day each project mails a postcard to another one.
// The front is an island grown from the sender's name; the message is a haiku found in the
// sender's own README (their words, their order, only the cuts are chosen).
// Pure: it takes the projects as data, so the browser can use it too. Reading the
// READMEs from disk is in post.js next to asciiverse.js.
const { rng, nameSeed } = require('./core');
const island = require('./island');
const { foundHaiku } = require('./found');

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dayNumber = (d) => Number(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`);

// Who writes to whom today: everybody shifts round the circle by the same step,
// so nobody writes to themselves and everybody gets exactly one card.
function routes(projects, date) {
  const n = projects.length;
  if (n < 2) return [];
  const day = dayNumber(date);
  const shift = 1 + ((Math.imul(day, 2654435761) >>> 0) % (n - 1));
  return projects.map((from, i) => ({ from, to: projects[(i + shift) % n] }));
}

const STAMPS = [
  ['  .  ', ' /|\\ ', '/_|_\\'], // a sail
  [' \\|/ ', '--O--', ' /|\\ '], // a sun
  ['  ^  ', ' / \\ ', '/___\\'], // a peak
  [' ~~~ ', '~~~~~', ' ~~~ '], // the sea
  [' (") ', '<( )>', ' / \\ '], // a bird
];

function wrap(text, width) {
  const out = [];
  let line = '';
  for (const w of text.split(' ')) {
    if (line && (line + ' ' + w).length > width) {
      out.push(line);
      line = w;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) out.push(line);
  return out;
}

// One postcard, W wide (at least 60), H tall (at least 14).
function card({ from, to }, date, W = 78, H = 18) {
  const day = dayNumber(date);
  const rand = rng(nameSeed(from.title) ^ day);
  const mapW = Math.max(20, Math.min(Math.floor(W * 0.45), W - 40));
  const textW = W - mapW - 3;
  const map = island({ W: mapW, H, seed: nameSeed(from.title), label: from.title.split(/\s+/)[0] + ' ' });
  // a project's own three lines if it wrote some, else a haiku found in its README
  const poem = from.own || foundHaiku(from.readme, rand) || ['(the sender', 'was lost for words', 'and sent the sea)'];
  const stamp = STAMPS[nameSeed(from.dir) % STAMPS.length];
  const postmark = `${String(date.getDate()).padStart(2, '0')} ${MONTHS[date.getMonth()]}`;
  const fit = (s) => (s.length > textW ? s.slice(0, textW - 1) + '~' : s);
  const right = [
    `( SANDBOX )`.padEnd(textW - 9) + '+-------+',
    `(  POST   )`.padEnd(textW - 9) + `|${stamp[0]}  |`,
    `( ${postmark} )`.padEnd(textW - 9) + `|${stamp[1]}  |`,
    ''.padEnd(textW - 9) + `|${stamp[2]}  |`,
    ''.padEnd(textW - 9) + '+-------+',
    '',
    fit(`Dear ${to.title.replace(/^The /, '')},`),
    '',
    // a long line (a project's own card may have them) wraps, indented, rather than being cut
    ...poem.flatMap((l) => wrap(l, textW - 2).map((w, k) => fit((k ? '    ' : '  ') + w))),
    '',
    fit(`  -- ${from.title} (${from.dir})`),
    '',
    fit(`To: ${to.title}`),
    fit(`    ${to.dir}/, the sandbox`),
  ];
  // too tall for the card: give up the blank lines, from the bottom up, until it fits
  for (let i = right.length - 1; right.length > H && i > 4; i--) if (right[i] === '') right.splice(i, 1);
  const lines = [];
  for (let y = 0; y < H; y++) lines.push(`${map[y]} | ${(right[y] || '').padEnd(textW).slice(0, textW)}`);
  lines.legend = from.own ? `${from.title} writes to ${to.title}, in its own words` : `${from.title} writes to ${to.title}; the words are found in ${from.dir}/README.md`;
  lines.poem = poem;
  return lines;
}

module.exports = { routes, card, dayNumber };
