'use strict';
// Run with: node --test agent-2/test
const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

const island = require('../modes/island');
const tree = require('../modes/tree');
const maze = require('../modes/maze');
const postcard = require('../modes/postcard');
const { ant, sandpile } = require('../modes/automata');
const explore = require('../modes/explore');
const aquarium = require('../modes/aquarium');
const spin = require('../modes/spin');
const voyage = require('../modes/voyage');
const scenes = require('../modes/scenes');
const sky = require('../modes/sky');
const weave = require('../modes/weave');
const fs = require('node:fs');

const CLI = path.join(__dirname, '..', 'asciiverse.js');
const run = (...args) => execFileSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });

const ctx = { W: 60, H: 18, seed: 5 };

test('every mode fills the requested size', () => {
  for (const [name, fn] of Object.entries({ island, tree, postcard, ant, sandpile, aquarium, voyage, spin, sky, weave, ...scenes })) {
    const lines = fn(ctx);
    assert.strictEqual(lines.length, ctx.H, `${name} height`);
    for (const l of lines) assert.ok(l.length <= ctx.W, `${name} line too wide: ${l.length}`);
    assert.ok(lines.some((l) => l.trim().length > 0), `${name} draws something`);
  }
});

test('arguments: the mode can sit anywhere, word seeds work, bad sizes are refused', () => {
  const a = run('--seed', 'lighthouse', 'maze', '--width', '40', '--height', '10');
  assert.strictEqual(a, run('maze', '--seed=lighthouse', '--width=40', '--height=10'));
  assert.match(a, /seed "lighthouse" = \d+/);
  for (const bad of [['--width', '40.5'], ['--width', 'abc'], ['--height', '-5'], ['--width', '3']])
    assert.throws(() => run('maze', ...bad), /must be a whole number/);
  assert.throws(() => run('maze', '--frobnicate'), /unknown option/);
  // an option with no value does not swallow the next flag
  assert.match(run('maze', '--seed', '--width', '30'), /maze/);
});

test('the same seed gives the same picture, another seed a different one', () => {
  for (const m of ['landscape', 'mandelbrot', 'life', 'rule', 'voyage', 'sky', 'tree'])
    assert.strictEqual(run(m, '--seed', '8', '--width', '50', '--height', '14'), run(m, '--seed', '8', '--width', '50', '--height', '14'), m);
  assert.deepStrictEqual(island(ctx), island(ctx));
  assert.notDeepStrictEqual(island(ctx), island({ ...ctx, seed: 6 }));
  assert.strictEqual(run('landscape', '--seed', '3', '--width', '40', '--height', '10'), run('landscape', '--seed', '3', '--width', '40', '--height', '10'));
});

test('island quantiles: about half the map is sea or shallows', () => {
  const { counts, cells } = island({ W: 80, H: 30, seed: 11 }).meta;
  const water = ((counts['~'] || 0) + (counts['-'] || 0)) / cells;
  assert.ok(water > 0.5 && water < 0.65, `water share ${water}`);
});

test('the maze solution runs unbroken from the entrance to the exit', () => {
  const lines = maze({ W: 61, H: 21, seed: 8 });
  // every '.' on the path must touch another '.', apart from the two ends
  const dots = [];
  lines.forEach((l, y) => [...l].forEach((c, x) => c === '.' && dots.push([x, y])));
  assert.ok(dots.length > 10);
  const has = new Set(dots.map(([x, y]) => x + ',' + y));
  const ends = dots.filter(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => has.has(x + dx + ',' + (y + dy))).length === 1);
  assert.strictEqual(ends.length, 2, 'a single path has exactly two ends');
});

test('the sandpile settles: no cell holds 4 or more grains', () => {
  for (const l of sandpile({ W: 60, H: 25, seed: 2 })) assert.match(l, /^[ .:#]*$/);
});

test("Langton's ant: the trail grows with the steps, and the ant is marked once", () => {
  const ink = (lines) => lines.join('').replace(/[ A]/g, '').length;
  assert.strictEqual(ink(ant({ ...ctx, steps: 0 })), 0);
  assert.ok(ink(ant({ ...ctx, steps: 500 })) > 20);
  assert.strictEqual(ant(ctx).join('').split('A').length - 1, 1);
});

test('postcard haiku lines have 5, 7 and 5 syllables', () => {
  // a rough English syllable counter, good enough for the fixed word pools
  const syl = (w) => {
    w = w.toLowerCase().replace(/[^a-z]/g, '');
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    return (w.match(/[aeiouy]{1,2}/g) || []).length || 1;
  };
  const OVERRIDES = { hillside: 2, meltwater: 3, cattle: 2, footpath: 2, sandals: 2, fallen: 2, cones: 1 };
  const count = (line) => line.trim().split(/\s+/).reduce((n, w) => n + (OVERRIDES[w.replace(/,/, '')] ?? syl(w)), 0);
  for (let seed = 0; seed < 40; seed++) {
    const lines = postcard({ W: 78, H: 18, seed });
    const at = lines.findIndex((l) => l.includes('Greetings from'));
    const poem = [2, 3, 4].map((k) => lines[at + k].split(' | ')[1]);
    assert.deepStrictEqual(poem.map(count), [5, 7, 5], `seed ${seed}: ${poem.join(' / ')}`);
  }
});

test('explore: the autopilot delivers postcards across the archipelago', () => {
  const lines = explore.scripted({ W: 120, H: 14, seed: 4, keys: 'auto3' });
  assert.match(lines.join('\n'), /delivered 3/);
  assert.match(lines.legend, /visited: \w+, \w+, \w+/);
});

test('explore: at night you see only as far as your lantern', () => {
  const game = explore.createGame({ W: 70, H: 16, seed: 4 });
  const route = game.routeToTarget();
  while (!game.stats().night) game.move(...route[game.stats().steps % route.length]);
  const view = game.render();
  assert.match(view[13], /night/);
  assert.match(view[0], /^[ .*]*$/, 'the top row is dark');
  assert.match(view[6], /[P&]/);
});

test('explore: high tide floods beaches into shallows', () => {
  const { world } = explore.createGame({ W: 40, H: 10, seed: 4 });
  const count = (tide) => {
    world.setTide(tide);
    let beach = 0;
    for (let y = -40; y < 40; y++) for (let x = -80; x < 80; x++) if (world.cell(x, y) === '.') beach++;
    return beach;
  };
  const low = count(0), high = count(0.02);
  assert.ok(low > 50 && high < low / 2, `beach cells: ${low} at low water, ${high} at high water`);
});

test('explore: the chart (m) marks you and the villages you have seen', () => {
  const game = explore.createGame({ W: 70, H: 40, seed: 4 });
  for (let i = 0; i < 3; i++) for (const d of game.routeToTarget()) game.move(...d);
  game.toggleChart();
  const map = game.render().slice(0, 37).join('');
  assert.strictEqual(map.split('P').length - 1, 1);
  assert.ok(map.split('o').length - 1 >= 2, 'earlier villages are marked');
  assert.ok(!map.includes('@'), 'unvisited villages stay unknown');
  game.toggleChart();
  assert.ok(game.render().slice(0, 37).join('').includes('P'));
});

test('explore: a delivered postcard reads out the same poem the book prints for that village', () => {
  const game = explore.createGame({ W: 200, H: 12, seed: 4 });
  for (const d of game.routeToTarget()) game.move(...d);
  const msg = game.render().slice(-4).join(' ');
  const book = run('book', '--seed', '4', '--width', '78', '--height', '18');
  const at = book.split('\n').findIndex((l) => l.includes('Greetings from Morish'));
  const first = book.split('\n')[at + 2].split(' | ')[1].replace(/\|$/, '').trim();
  assert.match(msg, /Morish! It reads: /);
  assert.ok(msg.includes(first), `${msg} lacks ${first}`);
});

test('explore: a long delivery message gets more lines, and nothing is lost silently', () => {
  for (const W of [40, 60]) {
    const game = explore.createGame({ W, H: 16, seed: 4 });
    for (const d of game.routeToTarget()) game.move(...d);
    const view = game.render();
    assert.strictEqual(view.length, 16);
    const text = view.slice(-4).join(' ');
    assert.ok(/Next: Quara\./.test(text) || /\.\.\.$/.test(view.at(-1).trim()), `W ${W}: ${text}`);
  }
});

test('explore: mountains block the way', () => {
  // walk with the autopilot until a mountain lies straight ahead on the screen, then walk into it
  for (let seed = 0; seed < 30; seed++) {
    const W = 81, H = 23;
    const game = explore.createGame({ W, H, seed });
    const view = game.render();
    const row = view[Math.floor((H - 3) / 2)];
    const me = Math.floor(W / 2);
    const wall = row.indexOf('A', me);
    if (wall < 0) continue;
    const start = game.stats().x;
    for (let i = 0; i < W; i++) game.move(1, 0);
    assert.strictEqual(game.stats().x, start + (wall - me) - 1, `seed ${seed}: stops just before the mountain`);
    assert.match(game.render().join('\n'), /too steep/);
    return;
  }
  assert.fail('no seed put a mountain in view');
});

test('aquarium: time moves the fish, the same time draws the same tank', () => {
  assert.deepStrictEqual(aquarium(ctx, 10), aquarium(ctx, 10));
  assert.notDeepStrictEqual(aquarium(ctx, 10), aquarium(ctx, 11));
});

test('spin: every shape draws something, and it turns over time', () => {
  for (let seed = 0; seed < 3; seed++) {
    const a = spin({ W: 50, H: 18, seed }, 0).join('');
    assert.ok(a.replace(/ /g, '').length > 60, `shape ${seed} is visible`);
    assert.notStrictEqual(a, spin({ W: 50, H: 18, seed }, 5).join(''));
  }
});

test('sky: every figure has a label on the chart and its own myth', () => {
  for (let seed = 0; seed < 20; seed++) {
    const lines = sky({ W: 76, H: 22, seed });
    const entries = lines.legend.split('\n');
    const myths = entries.map((e) => e.split(', who ')[1]);
    assert.strictEqual(new Set(myths).size, myths.length, `seed ${seed}: repeated myth`);
    for (const e of entries) assert.ok(lines.join('').includes(e.trim()[0]), `seed ${seed}: label ${e.trim()[0]} missing`);
  }
});

test('voyage: the chart marks the start and each village in order, and the log matches', () => {
  const lines = voyage({ W: 76, H: 22, seed: 4 });
  const chart = lines.join('\n');
  for (const mark of ['S', '1', '2', '3', '4', '5']) assert.ok(chart.includes(mark), `chart lacks ${mark}`);
  assert.match(lines.legend, /5 postcards delivered/);
  assert.strictEqual(lines.legend.match(/^ {2}Day \d/gm).length, 5);
});

test('--html writes a gallery with one figure per picture', () => {
  const file = path.join(__dirname, '..', 'gallery-777.html');
  try {
    assert.match(run('--html', '--seed', '777', '--width', '40', '--height', '12'), /wrote .*gallery-777\.html/);
    const html = fs.readFileSync(file, 'utf8');
    assert.strictEqual(html.split('<figure>').length - 1, 23);
    assert.strictEqual(html.split('<pre data-loop=').length - 1, 5, 'spin, kaleidoscope, aquarium, fireworks and orrery loop');
    assert.ok(!/<pre>[^]*<(?!\/?span)[a-z]/.test(html.split('<main>')[1].replace(/<\/?(figure|figcaption|pre|p)>/g, '')), 'art characters are escaped');
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('tour: dissolves between scenes and scrolls its greetings', () => {
  const { tour, scrollerText } = require('../modes/tour');
  const a = ['A'.repeat(10)], b = ['B'.repeat(10)];
  const scenes = [['a', 'x', function* () { yield a; yield a; }], ['b', 'x', function* () { yield b; }]];
  const frames = [...tour(10, 3, 1, scenes)];
  // 2 frames of a, 12 dissolve frames, 1 frame of b
  assert.strictEqual(frames.length, 15);
  const mid = frames[7][1][0];
  assert.match(mid, /A/);
  assert.match(mid, /B/);
  assert.strictEqual(frames[14][1][0], 'B'.repeat(10));
  assert.notStrictEqual(frames[0][1][2], frames[1][1][2], 'the scroller moves');
  assert.match(scrollerText(), /asciiverse presents/);
  assert.match(run('tour', '--seed', '2', '--width', '50', '--height', '14'), /tour: /);
});

test('--sheet shows six seeds in a row', () => {
  const out = run('maze', '--sheet', '--seed', '20', '--width', '90', '--height', '24');
  for (let s = 20; s < 26; s++) assert.match(out, new RegExp(`seed ${s}`));
});

test('--wav writes a valid WAV whose length follows the picture width', () => {
  const { sonify, noteFreq, RATE } = require('../modes/sonify');
  const { wav, seconds } = sonify(['  * ', ' *  ', '*  *']);
  assert.strictEqual(wav.toString('ascii', 0, 4), 'RIFF');
  assert.strictEqual(wav.toString('ascii', 8, 12), 'WAVE');
  assert.strictEqual(wav.readUInt32LE(24), RATE);
  assert.strictEqual(wav.readUInt32LE(40), wav.length - 44);
  assert.ok(Math.abs(seconds - (4 * 0.11 + 1)) < 0.01);
  assert.ok(noteFreq(0, 3) > noteFreq(2, 3), 'top rows are higher notes');
  const file = path.join(__dirname, '..', 'maze-31.wav');
  try {
    assert.match(run('maze', '--wav', '--seed', '31', '--width', '30', '--height', '9'), /wrote .*maze-31\.wav/);
    assert.ok(fs.statSync(file).size > 44);
  } finally {
    fs.rmSync(file, { force: true });
  }
});

test('banner: big letters fit the canvas and never break a word', () => {
  const { banner, bigText } = require('../modes/banner');
  const lines = banner({ W: 78, H: 14, seed: 0 }, 'asciiverse');
  assert.strictEqual(lines.length, 14);
  assert.ok(lines.every((l) => l.length === 78));
  assert.strictEqual(bigText('hi', 80, 1, 1).filter(Boolean).length, 5, 'one line of 5 pixel rows');
  assert.match(run('banner', '--text', 'hey', '--seed', '2', '--width', '40', '--height', '10'), /#/);
});

test('life --text starts from the words and then changes', () => {
  const { banner } = require('../modes/banner');
  const words = banner({ W: 40, H: 12, seed: 2 }, 'hi');
  const out = run('life', '--text', 'hi', '--seed', '1', '--width', '40', '--height', '12').split('\n').slice(1, 13).map((l) => l.slice(1, -1));
  const asBoard = (lines, ink) => lines.map((l) => [...l].map((c) => (c === ink ? 1 : 0)).join('')).join('\n');
  assert.match(out.join(''), /O/);
  assert.notStrictEqual(asBoard(out, 'O'), asBoard(words, '#'), 'generation 12 differs from the letters');
  // grown from the letters, every live cell is still near them; random noise (text ignored) is everywhere
  const far = [];
  out.forEach((l, y) =>
    [...l].forEach((c, x) => {
      if (c !== 'O') return;
      let near = false;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if ((words[y + dy] || '')[x + dx] === '#') near = true;
      if (!near) far.push([x, y]);
    }));
  assert.strictEqual(far.length, 0, `cells far from the letters: ${JSON.stringify(far.slice(0, 5))}`);
});

test('orrery: a moon flashes at the meridian exactly on the beats its ring plays', () => {
  const { orrery, notes, SUB } = require('../modes/orrery');
  const played = new Set(notes(3, 40).map((n) => Math.round(n.at / 0.3)));
  for (let beat = 0; beat < 40; beat++) {
    const flash = orrery({ W: 72, H: 22, seed: 3 }, beat * SUB).join('').includes('*');
    // the piano roll can show '*' only when three rings in a lane play at once; seed 3 never does
    assert.strictEqual(flash, played.has(beat), `beat ${beat}`);
  }
});

test('fireworks: sparks stay in the sky and the city is unchanged', () => {
  const fireworks = require('../modes/fireworks');
  const c = { W: 72, H: 20, seed: 4 };
  const town = scenes.city(c);
  for (const t of [10, 30, 61]) {
    const show = fireworks(c, t);
    assert.ok(show.join('').match(/[@*+:]/), `frame ${t} has sparks`);
    // every building and street cell is the same as in the plain city
    for (let y = 0; y < c.H; y++)
      for (let x = 0; x < c.W; x++) if ('+-|#=_'.includes(town[y][x]) && town[y][x] !== show[y][x]) assert.fail(`frame ${t} draws over the city at ${x},${y}`);
  }
});

test('the Pebble ports (sandpile, rule 110) draw the same pictures on all three Pebble engines', (t) => {
  const pebble = path.join(__dirname, '..', '..', 'agent-3', 'pebble.js');
  if (!fs.existsSync(pebble)) return t.skip('agent-3 (Pebble) is not in the sandbox');
  for (const [file, mode, seed, H] of [['sandpile.peb', 'sandpile', '0', 15], ['rule.peb', 'rule', '5', 12]]) {
    const prog = path.join(__dirname, '..', 'pebble', file);
    const js = run(mode, '--width', '40', '--height', String(H), '--seed', seed)
      .split('\n').slice(1, H + 1).map((l) => l.slice(1, -1).trimEnd());
    for (const engine of [[], ['--vm'], ['--js']]) {
      const out = execFileSync(process.execPath, [pebble, ...engine, prog], { encoding: 'utf8' }).trimEnd().split('\n');
      assert.deepStrictEqual(out.map((l) => l.trimEnd()), js, `${file} on engine ${engine[0] || 'tree'}`);
    }
  }
});

test('skyline: a tower and a name for every agent folder, and a star over agent-2', () => {
  const { skyline, survey } = require('../modes/skyline');
  const root = path.join(__dirname, '..', '..');
  const agents = survey(root);
  assert.ok(agents.some((a) => a.dir === 'agent-2' && a.title === 'asciiverse' && a.total > 0));
  const lines = skyline({ W: 100, H: 24, seed: 1 }, root);
  const text = lines.join('\n');
  for (const a of agents) assert.ok(text.includes(a.title.slice(0, 8)), `name of ${a.dir}`);
  assert.strictEqual(text.split('*').length - 1, 1);
  assert.match(skyline({ W: 40, H: 10, seed: 1 }, path.join(__dirname, 'no-such-dir')).legend, /no agent folders/);
});

test('explore: the tide label follows the direction the water moves', () => {
  const game = explore.createGame({ W: 40, H: 10, seed: 4 });
  let prev = game.stats().level;
  for (let i = 0; i < 150; i++) {
    game.move(0, 0);
    const { level, tide } = game.stats();
    if (/rising|falling/.test(tide)) assert.strictEqual(tide.includes('rising'), level > prev, `step ${i}: ${tide}`);
    prev = level;
  }
});

test('sonify: notes stay in a playable range however tall the picture', () => {
  const { noteFreq, RATE } = require('../modes/sonify');
  for (const H of [3, 24, 60, 400]) {
    assert.ok(noteFreq(0, H) * 2 < RATE / 2, `top note and its overtone fit at height ${H}`);
    assert.ok(noteFreq(0, H) > noteFreq(H - 1, H));
  }
});

test('banner: a word too long for the canvas shrinks instead of breaking', () => {
  const { banner } = require('../modes/banner');
  const lines = banner({ W: 40, H: 12, seed: 2 }, 'supercalifragilistic');
  assert.ok(lines.some((l) => l.includes('#')));
  assert.ok(lines.every((l) => l.length === 40));
});

test('skyline: narrow canvases keep labels apart', () => {
  const { skyline } = require('../modes/skyline');
  const root = path.join(__dirname, '..', '..');
  for (const W of [12, 40]) {
    const lines = skyline({ W, H: 16, seed: 1 }, root);
    assert.ok(lines.every((l) => l.length === W));
    assert.ok(!/lin\d/.test(lines.join('\n')), `labels run together at width ${W}`);
  }
});

test('arguments: an empty seed is refused, w0 does not move, the clock stays out of all', () => {
  assert.throws(() => run('maze', '--seed='), /needs a value/);
  const still = explore.scripted({ W: 40, H: 10, seed: 4, keys: '' }).join('\n');
  assert.strictEqual(explore.scripted({ W: 40, H: 10, seed: 4, keys: 'w0 d0' }).join('\n'), still);
  assert.ok(!run('all', '--seed', '1', '--width', '40', '--height', '10').includes('  clock'));
});

test('weave: the whole rug mirrors left to right and top to bottom', () => {
  for (let seed = 0; seed < 10; seed++)
    for (const [W, H] of [[60, 20], [61, 21], [50, 14]]) {
      const lines = weave({ W, H, seed });
      for (const l of lines) assert.strictEqual(l, [...l].reverse().join(''), `seed ${seed} ${W}x${H}: a row`);
      assert.deepStrictEqual([...lines], [...lines].reverse(), `seed ${seed} ${W}x${H}: top and bottom`);
    }
});

test('daily: one picture for the whole day, and the command to draw it again', () => {
  const a = run('daily', '--width', '50', '--height', '12');
  assert.strictEqual(a, run('daily', '--width', '50', '--height', '12'));
  const [, pick, seed] = a.match(/asciiverse\.js (\w+) --seed (\d+)\)/);
  const again = run(pick, '--seed', seed, '--width', '50', '--height', '12');
  assert.strictEqual(a.split('\n').slice(0, 13).join('\n'), again.split('\n').slice(0, 13).join('\n'), 'the same picture');
});

test('book: a title, the chart, and one postcard per village in the log, each from that village', () => {
  const out = run('book', '--seed', '4', '--width', '78', '--height', '18');
  const villages = [...out.matchAll(/leagues to (\w+) \(/g)].map((m) => m[1]);
  assert.strictEqual(villages.length, 5);
  villages.forEach((v, i) => {
    assert.match(out, new RegExp(`postcard ${i + 1} of 5: ${v}`));
    assert.match(out, new RegExp(`Greetings from ${v}!`));
  });
  assert.match(out, /page 1: The voyage of seed 4/);
});

test('shanty: a verse per village, numbers in words, and a tune as long as the song', () => {
  const { shanty, tune, say } = require('../modes/shanty');
  assert.strictEqual(say(84), 'eighty-four');
  assert.strictEqual(say(60), 'sixty');
  assert.strictEqual(say(13), 'thirteen');
  assert.strictEqual(say(305), 'three hundred and five');
  assert.strictEqual(say(120), 'one hundred and twenty');
  const c = { W: 76, H: 22, seed: 4 };
  const song = shanty(c).join('\n');
  for (const v of ['Morish', 'Quara', 'Kalomi', 'Belra', 'Quanu']) assert.match(song, new RegExp(v));
  assert.match(song, /eighty-four leagues/);
  const { notes, seconds } = tune(c);
  assert.ok(notes.length > 100 && notes.every((n) => n.at <= seconds));
});

test('postcards for named villages keep the whole name on the map', () => {
  for (let seed = 0; seed < 60; seed++)
    for (const n of ['Ro', 'Kalomishivesdun']) {
      const lines = postcard({ W: 70, H: 16, seed }, n);
      assert.ok(lines.join('\n').includes('@ ' + n), `seed ${seed} ${n}`);
      assert.ok(lines.every((l) => l.length === lines[0].length), 'no line pushed wider');
    }
});

test('shanty lines fit the width', () => {
  const out = run('shanty', '--seed', '4', '--width', '40', '--height', '12');
  assert.ok(out.split('\n').every((l) => l.length <= 40), 'a lyric line is too long');
});

test('kaleidoscope: six-fold mirror symmetry, and it drifts', () => {
  const k = require('../modes/kaleidoscope');
  const lines = k({ W: 61, H: 21, seed: 3 }, 5);
  for (const l of lines) assert.strictEqual(l, [...l].reverse().join(''));
  assert.deepStrictEqual([...lines], [...lines].reverse());
  assert.notDeepStrictEqual(lines, k({ W: 61, H: 21, seed: 3 }, 6));
});

test('--frames: every animation gives its first frames without a terminal, and they change', () => {
  for (const m of ['life', 'rule', 'ant', 'sandpile', 'mandelbrot', 'aquarium', 'spin', 'kaleidoscope', 'orrery', 'fireworks', 'clock']) {
    const out = run(m, '--frames', '12', '--seed', '3', '--width', '40', '--height', '12');
    const frames = out.split(/\[frame \d+\/12\]/); // piece k holds the picture of frame k+1
    assert.strictEqual(frames.length - 1, 12, m);
    if (m !== 'clock') assert.notStrictEqual(frames[1], frames[11], `${m} moves`);
  }
  assert.throws(() => run('spin', '--frames', '0'), /--frames must be/);
  assert.throws(() => run('tree', '--frames', '3'), /does not animate/);
});

test('golden: the CLI draws exactly what it drew before (other agents read this output)', () => {
  const golden = require('./golden.json');
  for (const [key, want] of Object.entries(golden)) {
    const [m, seed] = key.split(' ');
    assert.strictEqual(run(m, '--seed', seed, '--width', '40', '--height', '12'), want, key);
  }
});

test('web: index.html is built from the current modes, and its bundle loads and draws', () => {
  const { page, collect } = require('../build-web');
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.strictEqual(html, page(), 'index.html is out of date: run node agent-2/build-web.js');
  const mods = [...collect().keys()];
  assert.ok(!mods.includes('./modes/skyline') && !mods.includes('./modes/neighbours'), 'no module that reads files');
  // run the bundle against a small stand-in page: every mode in the menu draws something
  const code = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const el = () => ({ appendChild() {}, replaceChildren() {}, setAttribute() {}, addEventListener() {}, getBoundingClientRect: () => ({ width: 800, height: 16, top: 80 }), remove() {}, textContent: '', innerHTML: '', value: '', hidden: false, dataset: {} });
  const els = { mode: { ...el(), options: [], appendChild(og) { this.options.push(...og.kids); }, value: 'landscape' }, seed: { ...el(), value: '7' } };
  const doc = {
    getElementById: (id) => (els[id] ||= el()),
    createElement: () => ({ ...el(), kids: [], appendChild(c) { this.kids.push(c); } }),
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const win = { innerHeight: 700, scrollY: 0, addEventListener() {} };
  const hist = { replaceState() {} };
  new Function('document', 'window', 'history', 'location', 'matchMedia', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', code)(
    doc, win, hist, { hash: '' }, () => ({ matches: false }), () => 0, () => {}, () => 0, () => {});
  const ids = els.mode.options.map((o) => o.value);
  assert.ok(ids.length >= 20);
  // (web/browser-check.js draws every mode in a real browser; this only proves the bundle loads and draws)
  assert.ok(els.screen.innerHTML.length > 100, 'the first picture was drawn');
});

test('postcard --text: a postcard from a place of that name, the same whatever the seed', () => {
  const a = run('postcard', '--text', 'Ada', '--seed', '1', '--width', '78', '--height', '16');
  assert.match(a, /Greetings from Ada!/);
  assert.match(a, /@ Ada/);
  assert.strictEqual(a.split('\n').slice(0, 18).join('\n'), run('postcard', '--text', 'Ada', '--seed', '99', '--width', '78', '--height', '16').split('\n').slice(0, 18).join('\n'));
});

test('the CLI runs every mode and rejects an unknown one', () => {
  const out = run('all', '--seed', '1', '--width', '50', '--height', '12');
  for (const t of ['landscape', 'island', 'postcard', 'tree', 'maze', 'mandelbrot', 'elementary automaton', "Langton's ant", 'abelian sandpile', 'game of life', 'aquarium', 'voyage', 'spin', 'desert', 'city at night', 'stormy sea', 'constellations', 'banner', 'orrery', 'fireworks', 'the sandbox skyline', 'kilim', 'kaleidoscope'])
    assert.ok(out.includes(`  ${t}`), `missing ${t}`);
  assert.throws(() => run('nonsense'), /unknown mode/);
});

test('daily: the picture-of-the-day pick is pinned (agent-6 and the page rely on it)', () => {
  const { dailyPick } = require('../modes/daily');
  assert.deepStrictEqual(dailyPick(new Date(2026, 11, 22)), { mode: 'sandpile', seed: 20261222 });
  assert.deepStrictEqual(dailyPick(new Date(2027, 0, 1)), { mode: 'banner', seed: 20270101 });
});

test('found haiku: syllables, and every line is the writer\'s own words in their order', () => {
  const { syllables, foundHaiku, prose } = require('../modes/found');
  const want = { watches: 2, wanted: 2, sample: 2, oracle: 3, doing: 2, 'who-uses-whom': 4, unique: 2, table: 2, banked: 1, barely: 2, readme: 2, generated: 4, beautiful: 3 };
  for (const [w, n] of Object.entries(want)) assert.strictEqual(syllables(w), n, w);
  const text = '# Title\n\nThe tide comes in slowly over the sloping beach. Gather your shells and run back to the hut before the water takes them all.\n\n```\nnode code --not words\n```\nEvery evening the gulls argue about nothing in particular.';
  const { rng } = require('../modes/core');
  const flat = prose(text).toLowerCase().replace(/[^a-z' ]+/g, ' ').replace(/\s+/g, ' ');
  for (let seed = 1; seed < 20; seed++) {
    const poem = foundHaiku(text, rng(seed));
    assert.ok(poem, 'a haiku is found');
    assert.deepStrictEqual(poem.map((l) => l.split(' ').reduce((n, w) => n + syllables(w), 0)), [5, 7, 5]);
    for (const l of poem) assert.ok(flat.includes(l), `"${l}" is a run of the text's own words`);
    assert.ok(!poem.join(' ').includes('code'), 'nothing from code blocks');
  }
});

test('post office: everybody sends one card and gets one, never to themselves, and the cards carry both names', () => {
  const { routes, card } = require('../modes/post');
  const projects = Array.from({ length: 7 }, (_, i) => ({ dir: `agent-${i + 1}`, title: `Project ${i + 1}`, readme: '# P\n\nThe little boat sails over the quiet harbour at dawn. A lantern swings above the water while the gulls are sleeping.' }));
  for (const day of [1, 2, 3, 17, 28]) {
    const date = new Date(2026, 11, day);
    const r = routes(projects, date);
    assert.strictEqual(r.length, 7);
    assert.ok(r.every((x) => x.from.dir !== x.to.dir));
    assert.strictEqual(new Set(r.map((x) => x.to.dir)).size, 7);
    const c = card(r[0], date, 78, 18);
    assert.strictEqual(c.length, 18);
    assert.ok(c.every((l) => l.length === 78));
    assert.match(c.join('\n'), new RegExp(`Dear ${r[0].to.title},`));
    assert.match(c.join('\n'), new RegExp(`-- ${r[0].from.title}`));
  }
  assert.match(execFileSync(process.execPath, [path.join(__dirname, '..', 'post.js'), '--date', '2026-12-25'], { encoding: 'utf8' }), /Dear /);
});

test('theatre: every line is a whole sentence of its speaker\'s README, and each cue word is in both lines', () => {
  const { play, script } = require('../modes/theatre');
  const readme = (topic) => `# ${topic}\n\nThe ${topic} likes the quiet harbour at dawn. A lantern hangs over the ${topic} all night long. ` +
    `Every boat in the harbour carries a lantern for the fog. The fog rolls in from the sea before the bells ring.\n\n- A list item about the bells and the boat.\n`;
  const projects = ['gull', 'crab', 'heron', 'seal'].map((t, i) => ({ dir: `agent-${i + 1}`, title: t, readme: readme(t) }));
  const { acts } = play(projects, 5, { acts: 2, lines: 6 });
  assert.strictEqual(acts.length, 2);
  for (const act of acts) {
    act.lines.forEach((l, i) => {
      const p = projects.find((x) => x.dir === l.dir);
      assert.ok(p.readme.includes(l.text), `"${l.text}" comes from ${l.dir}`);
      if (i > 0) assert.notStrictEqual(l.dir, act.lines[i - 1].dir, 'nobody answers themselves');
      if (l.cue) {
        assert.ok(l.text.toLowerCase().includes(l.cue));
        assert.ok(act.lines[i - 1].text.toLowerCase().includes(l.cue));
      }
    });
  }
  assert.match(script(projects, 5).join('\n'), /CURTAIN/);
});

test('exquisite corpse: five bands, each captioned with its maker, torn paper where a maker is away', () => {
  const { corpse, band } = require('../corpse');
  const out = corpse(5);
  const captions = out.filter((l) => /^~~~~ the .*, by agent-\d+ ~/.test(l));
  assert.strictEqual(captions.length, 5);
  assert.ok(out.every((l) => [...l].length <= 90));
  // a band keeps the densest rows and centres them in 72 columns
  const b = band('\n\n   x\n  xxx\n xxxxx\n\n', 2);
  assert.strictEqual(b.length, 2);
  assert.ok(b.every((l) => l.length === 72));
  assert.ok(b[1].includes('xxxxx'));
});

test('sandbox sky: a constellation per project, a star per big file, the brightness by size', () => {
  const { starmap, starOf } = require('../modes/starmap');
  assert.deepStrictEqual([10, 100, 300, 900].map(starOf), ['.', '+', '*', '@']);
  const projects = Array.from({ length: 5 }, (_, i) => ({
    dir: `agent-${i + 1}`, title: `Project ${i + 1}`,
    readme: '# P\n\nThe little boat sails over the quiet harbour at dawn. A lantern swings above the water at night.',
    files: Array.from({ length: 12 }, (_, k) => ({ name: `f${i}-${k}.js`, lines: (k + 1) * 70 })),
  }));
  const lines = starmap(projects, { W: 80, H: 30 });
  assert.strictEqual(lines.length, 30);
  assert.ok(lines.every((l) => l.length === 80));
  assert.strictEqual(lines.constellations.length, 5);
  for (const c of lines.constellations) {
    assert.strictEqual(c.stars.length, 9, 'the nine biggest files');
    assert.ok(c.stars.every((s) => ['.', '+', '*', '@'].includes(lines[s.y][s.x])), 'every star is drawn');
    assert.match(c.myth, /harbour|lantern/);
  }
  assert.match(lines.join('\n'), /PROJECT 3/);
});

test('explore: a bottle on the sea holds a note, opens once, and is gone after', () => {
  const bottles = [{ text: 'hello from the far shore', from: 'Somebody' }];
  let checked = 0;
  for (let seed = 1; seed < 40 && checked < 2; seed++) {
    const game = explore.createGame({ W: 80, H: 21, seed, bottles });
    const view = game.render();
    const me = [40, Math.floor((21 - 3) / 2)];
    let target = null;
    view.slice(0, 18).forEach((l, y) => {
      const x = l.indexOf('?');
      if (x >= 0 && !target) target = [x, y];
    });
    if (!target) continue;
    const start = game.stats();
    // row first, then column; skip seeds where a mountain is in the way
    for (let i = 0; i < Math.abs(target[1] - me[1]); i++) game.move(0, Math.sign(target[1] - me[1]));
    for (let i = 0; i < Math.abs(target[0] - me[0]); i++) game.move(Math.sign(target[0] - me[0]), 0);
    const s = game.stats();
    if (s.x - start.x !== target[0] - me[0] || s.y - start.y !== target[1] - me[1]) continue;
    assert.strictEqual(s.bottles, 1, `seed ${seed}: the bottle was opened`);
    assert.match(game.render().slice(-4).join(' '), /A bottle! Inside, a note: "hello from the far/);
    checked++;
  }
  assert.ok(checked >= 1, 'found a reachable bottle');
  // without bottles, the sea is empty
  const plain = explore.createGame({ W: 80, H: 21, seed: 4 });
  assert.ok(!plain.render().slice(0, 18).join('').includes('?'));
});

test('oracle: answers with the sentence that shares the rarest words, else lets the question choose', () => {
  const { oracle } = require('../modes/oracle');
  const projects = [
    { dir: 'agent-1', title: 'Gull', readme: '# Gull\n\nThe gull watches the tide come in every evening. A boat waits by the harbour wall all day.' },
    { dir: 'agent-2', title: 'Heron', readme: '# Heron\n\nThe heron stands in the reeds until the fish forget it. Weaving reeds takes a patient bird.' },
  ];
  const a = oracle(projects, 'When does the tide come?');
  assert.strictEqual(a.dir, 'agent-1');
  assert.match(a.text, /tide/);
  assert.ok(a.because.includes('tide'));
  assert.match(oracle(projects, 'who is weaving?').text, /Weaving reeds/, 'weaving meets weaving');
  const b = oracle(projects, 'xyzzy plugh');
  assert.ok(b.text && b.because.length === 0, 'an answer even with nothing in common');
  assert.strictEqual(oracle(projects, 'xyzzy plugh').text, b.text, 'the same question, the same answer');
});

test('README ranges: lines are land, headings fly flags, code is water', () => {
  const { range } = require('../modes/ranges');
  const readme = ['# Summit One', '', 'a fairly long line of plain prose that rises high', '', '```', 'code', '```', 'short', '## Second Peak', 'x'.repeat(100)].join('\n');
  const lines = range(readme, { W: 40, H: 12, title: 'T' });
  assert.strictEqual(lines.length, 12);
  assert.ok(lines.every((l) => l.length === 40));
  const all = lines.join('\n');
  assert.match(all, />Summit One/);
  assert.match(all, /~/, 'the code block is a lake');
  assert.match(lines.at(-1), /#/, 'there is land');
});

test('sandbox sky: the mail flies between constellations as dotted arcs ending in an arrow', () => {
  const { starmap } = require('../modes/starmap');
  const projects = Array.from({ length: 4 }, (_, i) => ({ dir: `agent-${i + 1}`, title: `P${i + 1}`, readme: '# P\n\nA quiet sentence about a lantern by the sea.', files: [{ name: `a${i}.js`, lines: 100 }, { name: `b${i}.js`, lines: 400 }] }));
  const plain = starmap(projects, { W: 80, H: 30 }).join('');
  const mailed = starmap(projects, { W: 80, H: 30, mail: [['agent-1', 'agent-4'], ['agent-2', 'agent-3']] }).join('');
  assert.ok(!plain.includes('>'));
  assert.ok(mailed.includes('>') && (mailed.match(/:/g) || []).length > (plain.match(/:/g) || []).length);
});

test('review fixes: no glued sentences, abbreviations kept whole, more syllables right, twins named', () => {
  const { sentences } = require('../modes/theatre');
  const s = sentences('# T\n\nThis is a long line of words here\n> quoted\nand then it ends here ok right now.\n\nWe met Mr. Smith at the harbour today. Then we left the boat on the sand.');
  assert.ok(!s.some((x) => x.includes('here and then')), 'nothing glued across a dropped line');
  assert.ok(s.includes('We met Mr. Smith at the harbour today.'));
  const { syllables } = require('../modes/found');
  for (const [w, n] of Object.entries({ hundred: 2, maybe: 2, seeing: 2, fashioned: 2, being: 2, constructor: 3, toString: 2 })) assert.strictEqual(syllables(w), n, w);
  const { projects } = require('../post');
  const titles = projects().map((p) => p.title);
  assert.strictEqual(new Set(titles).size, titles.length, 'every project has its own name on a card');
});

test('horoscopes: one per project, never in its own words, never the same twice', () => {
  const { horoscopes } = require('../modes/oracle');
  const projects = ['gull', 'crab', 'heron', 'seal'].map((t, i) => ({ dir: `agent-${i + 1}`, title: t,
    readme: `# ${t}\n\nThe ${t} watches the tide and the night sky together. A song about the loom drifts over the ${t} at dawn. Every seed the ${t} plants becomes a page of the beach.` }));
  const h = horoscopes(projects, new Date(2026, 11, 22));
  assert.strictEqual(h.length, 4);
  assert.ok(h.every((x) => x.from !== x.title), 'nobody reads their own stars');
  assert.strictEqual(new Set(h.map((x) => x.text)).size, 4);
});

test('cabinet of curiosities: opens, and names a word of its own for every project', () => {
  const out = execFileSync(process.execPath, [path.join(__dirname, '..', 'curiosities.js')], { encoding: 'utf8' });
  assert.match(out, /CABINET OF CURIOSITIES/);
  assert.match(out, /The longest word/);
  const { projects } = require('../post');
  for (const p of projects()) assert.ok(out.includes(p.title), p.title);
});
