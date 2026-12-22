'use strict';
// A postcard from a place that does not exist: an island map, a stamp,
// and a haiku written from what the map actually contains.
const { rng } = require('./core');
const island = require('./island');

// Each line is a fixed syllable count: 5, 7, 5. Chosen by the island's dominant features.
const POOL = {
  sea: {
    5: ['the sea holds its breath', 'salt wind on the reef', 'grey tide, open hands'],
    7: ['each road here ends in the waves', 'the far shore is only fog', 'gulls argue over the boats'],
  },
  river: {
    5: ['three rivers run down', 'cold water, quick stones', 'the stream finds the sea'],
    7: ['meltwater learns each cold stone', 'a river splits the green fields', 'the ferry waits for no one'],
  },
  peak: {
    5: ['snow on the high ridge', 'the old peaks keep watch', 'stone teeth in the clouds'],
    7: ['the mountain wears the first light', 'goats climb where the map turns white', 'cloud pours over the high pass'],
  },
  forest: {
    5: ['pines lean into dusk', 'the woods smell of rain', 'moss on each old root'],
    7: ['an owl counts the fallen cones', 'the forest keeps its own time', 'deep green under the hillside'],
  },
  grass: {
    5: ['long grass, slow cattle', 'the meadow hums bees', 'wind combs the green hill'],
    7: ['a footpath worn by sandals', 'the fields roll down to the beach', 'sheep drift like clouds on the hill'],
  },
};
const CLOSERS = ['I wish you were here', 'the lamps come on now', 'I will write again', 'come before winter'];

function haiku(meta, rand) {
  const c = meta.counts;
  const land = meta.cells - (c['~'] || 0) - (c['-'] || 0);
  const score = {
    sea: ((c['~'] || 0) / meta.cells) * 1.2,
    river: ((c['%'] || 0) / land) * 6,
    peak: (((c.A || 0) + (c['^'] || 0)) / land) * 2,
    forest: ((c.T || 0) / land) * 2.5,
    grass: ((c['"'] || 0) / land) * 1.5,
  };
  for (const k in score) score[k] += rand() * 0.15; // a little chance, so similar islands differ
  const themes = Object.keys(score).sort((a, b) => score[b] - score[a]);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  return [pick(POOL[themes[0]][5]), pick(POOL[themes[1]][7]), rand() < 0.5 ? pick(CLOSERS) : pick(POOL[themes[2]][5])];
}

function postcard({ W, H, seed }, nameOverride) {
  const rand = rng(seed * 7919 + 1);
  // the text column needs ~38 characters for the longest haiku line; the map takes the rest
  const mapW = Math.max(16, Math.min(Math.floor(W * 0.6), W - 41));
  const textW = W - mapW - 3;
  const map = island({ W: mapW, H, seed, label: nameOverride });
  const name = nameOverride || map.meta.name;
  const poem = haiku(map.meta, rand);

  const art = [
    ['  /\\  ', ' /  \\ '],
    ['   |\\  ', ' __|_\\_'],
    ['  \\|/  ', ' --o-- '],
    ['  ,-.  ', ' ( @ ) '],
  ][Math.floor(rand() * 4)];
  const stamp = ['+-------+', ...art.map((r) => `|${r.padEnd(7).slice(0, 7)}|`), `|  ${String(seed % 100).padStart(2, '0')}c  |`, '+-------+'];
  const text = [
    ...stamp.map((l) => l.padStart(textW)),
    '',
    `Greetings from ${name}!`,
    '',
    ...poem.map((l) => '  ' + l),
    '',
    `  -- the ${['ferryman', 'cartographer', 'lighthouse keeper', 'goat herder'][Math.floor(rand() * 4)]}`,
    '',
    'To: whoever runs this',
    '    _______________',
    '    _______________',
  ];
  const lines = [];
  for (let y = 0; y < H; y++) {
    const right = (text[y] || '').slice(0, textW).padEnd(textW);
    lines.push(map[y] + ' | ' + right);
  }
  lines.legend = `postcard from ${name}, a place that does not exist`;
  return lines;
}

module.exports = postcard;
