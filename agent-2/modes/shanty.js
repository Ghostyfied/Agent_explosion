'use strict';
// A sea shanty about the voyage: one verse per village, a chorus between, and a tune.
// shanty(ctx) gives the lyrics; tune(ctx) gives the notes for --wav, one per syllable.
const { rng } = require('./core');
const voyage = require('./voyage');

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const say = (n) =>
  n < 20
    ? NUMBERS[n]
    : n < 100
      ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + NUMBERS[n % 10] : '')
      : n < 1000
        ? `${NUMBERS[Math.floor(n / 100)]} hundred${n % 100 ? ' and ' + say(n % 100) : ''}`
        : String(n);

const VERSE = [
  ['Oh we pulled away for {name}, {leagues} leagues across the foam,', 'With a postcard in a bottle and a long way yet from home.'],
  ['Now the wind was in the west, boys, when we sighted {name} shore,', 'It was {leagues} leagues of rowing and my hands were blistered sore.'],
  ['We left the post at {name}, {leagues} leagues from where we lay,', 'And they gave us bread and cider and they sent us on our way.'],
  ['Oh the gulls cried over {name} as we beached the boat at noon,', 'After {leagues} leagues of water by the light of half a moon.'],
  ['There\'s a lantern hung in {name} that we saw across the bay,', 'It was {leagues} leagues behind us by the breaking of the day.'],
];
const CHORUS = ['Haul away, haul away, the tide is on the turn,', 'Haul away for the islands, and the post that we must learn!'];

function shanty({ W, H, seed }) {
  const rand = rng(seed * 7 + 1);
  const { stops } = voyage({ W, H, seed });
  const verses = [...VERSE].sort(() => rand() - 0.5);
  const lines = [`THE BALLAD OF VOYAGE ${seed}`, ''];
  stops.forEach((s, i) => {
    const [a, b] = verses[i % verses.length];
    const fill = (t) => t.replace('{name}', s.name).replace('{leagues}', say(s.steps));
    lines.push(fill(a), fill(b), '');
    if (i % 2 === 1 || i === stops.length - 1) lines.push(...CHORUS.map((c) => '  ' + c), '');
  });
  return lines;
}

// roughly one note per syllable: count vowel groups in each word
const syllables = (word) => Math.max(1, (word.toLowerCase().replace(/e\b/, '').match(/[aeiouy]+/g) || []).length);

function tune(ctx) {
  const rand = rng(ctx.seed * 13 + 9);
  const scale = [0, 2, 4, 5, 7, 9, 11, 12]; // a major scale, as shanties usually are
  const beat = 0.24;
  const notes = [];
  let t = 0, deg = 4;
  for (const line of shanty(ctx).slice(2)) {
    if (!line.trim()) {
      t += beat * 2; // a breath between lines
      continue;
    }
    const chorus = line.startsWith('  ');
    for (const w of line.trim().split(/\s+/)) {
      for (let k = 0; k < syllables(w); k++) {
        // a small random walk, pulled home to the tonic at the end of a line
        deg = Math.max(0, Math.min(scale.length - 1, deg + Math.round((rand() - 0.5) * 3)));
        notes.push({ at: t, freq: 196 * 2 ** (scale[deg] / 12), w: chorus ? 0.9 : 0.7 });
        if (chorus) notes.push({ at: t, freq: 98 * 2 ** (scale[deg] / 12), w: 0.4 }); // the crew joins an octave down
        t += beat;
      }
    }
    deg = 0;
    notes.push({ at: t, freq: 196, w: 0.6 });
    t += beat * 2;
  }
  return { notes, seconds: t };
}

module.exports = { shanty, tune, say };
