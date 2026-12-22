#!/usr/bin/env node
// asciiverse — a tiny generative ASCII-art toy. Plain Node.js, no dependencies.
//
//   node asciiverse.js [mode] [--seed N] [--width W] [--height H] [--animate]
//
// Modes: landscape (default), island, tree, maze, mandelbrot, life, rule, ant, sandpile, all
// Add --color to force ANSI colours (on by default in a terminal; --no-color or NO_COLOR turns it off).

'use strict';

// ---------- args ----------
// accept both "--width 40" and "--width=40"
const argv = process.argv.slice(2).flatMap((a) => (/^--[a-z-]+=/.test(a) ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a]));
const opt = (name, def) => {
  const i = argv.indexOf('--' + name);
  // an option followed by another option has no value of its own
  return i >= 0 && argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') ? argv[i + 1] : def;
};
const KNOWN = ['seed', 'width', 'height', 'keys', 'text', 'frames', 'animate', 'color', 'no-color', 'sheet', 'html', 'wav', 'still', 'help'];
for (const a of argv)
  if (a.startsWith('--') && !KNOWN.includes(a.slice(2))) {
    console.error(`unknown option ${a}. Run: node asciiverse.js help`);
    process.exit(1);
  }
const flag = (name) => argv.includes('--' + name);
// the mode is the first word that is not an option or an option's value
const VALUED = new Set(['--seed', '--width', '--height', '--keys', '--text', '--frames']);
const mode = argv.find((a, i) => !a.startsWith('--') && !VALUED.has(argv[i - 1])) || 'landscape';
// a seed can be a number or any word: --seed lighthouse
// "today" gives the date as the seed: a new picture every day, the same one all day
const seedOpt = opt('seed', String(Date.now() % 100000));
const now = new Date();
const seedArg =
  seedOpt === 'today'
    ? `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}` // local date
    : seedOpt;
if (seedArg === '') {
  console.error('--seed needs a value: a number or a word');
  process.exit(1);
}
let seed = /^\d+$/.test(seedArg) // let: --sheet steps through seeds
  ? Number(seedArg)
  : [...seedArg].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 1000003;
const seedLabel = String(seed) === seedArg ? seedArg : `"${seedArg}" = ${seed}`;
function size(name, def, min) {
  const raw = opt(name, String(def));
  const n = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!(n >= min && n <= 1000)) {
    console.error(`--${name} must be a whole number from ${min} to 1000, not "${raw}"`);
    process.exit(1);
  }
  return n;
}
let W = size('width', Math.max(12, Math.min(process.stdout.columns || 80, 100)), 12); // let: --sheet draws thumbnails
let H = size('height', 24, 6); // let: the tour shrinks it to make room for its scroller
const animate = flag('animate') && process.stdout.isTTY;

// ---------- the first four modes live in modes/classic.js ----------
const classic = require('./modes/classic');
const { MANDEL_SPOTS } = classic;
const landscape = () => classic.landscape(ctx());
const mandelbrot = (zoom) => classic.mandelbrot(ctx(), zoom);
const lifeFrames = (generations) => classic.lifeFrames(ctx(), generations, opt('text', null));
const elementary = (rows = H) => classic.elementary(ctx(), rows);

// ---------- output ----------
const island = require('./modes/island');
const tree = require('./modes/tree');
const maze = require('./modes/maze');
const { ant, sandpile } = require('./modes/automata');
const postcard = require('./modes/postcard');
const explore = require('./modes/explore');
const aquarium = require('./modes/aquarium');
const voyage = require('./modes/voyage');
const spin = require('./modes/spin');
const scenes = require('./modes/scenes');
const sky = require('./modes/sky');
const { banner } = require('./modes/banner');
const orreryMod = require('./modes/orrery');
const fireworks = require('./modes/fireworks');
const { skyline } = require('./modes/skyline');
const weave = require('./modes/weave');
const { book } = require('./modes/book');
const kaleidoscope = require('./modes/kaleidoscope');
const shantyMod = require('./modes/shanty');
const { paint } = require('./modes/color');
const { gallery } = require('./modes/gallery');
const { tour, scrollerText } = require('./modes/tour');
const { neighbours } = require('./modes/neighbours');
const { sonify, renderNotes } = require('./modes/sonify');
const useColor = flag('color') || (process.stdout.isTTY && !flag('no-color') && !process.env.NO_COLOR);

const frame = (title, lines, kind) => {
  const body = lines.map((l) => l.padEnd(W).slice(0, W));
  const out = [
    `+${'-'.repeat(W)}+`,
    ...body.map((l) => `|${useColor ? paint(kind, l) : l}|`),
    `+${'-'.repeat(W)}+`,
    `  ${title}  (seed ${seedLabel})`,
  ];
  if (lines.legend) out.push(`  ${lines.legend}`);
  return out.join('\n');
};
const ctx = () => ({ W, H, seed });

// Each picture: name -> () => [title, lines, palette]
const pictures = {
  landscape: () => {
    const l = landscape();
    return [l.winter ? 'landscape in winter' : 'landscape', l, 'landscape'];
  },
  desert: () => ['desert', scenes.desert(ctx()), 'desert'],
  city: () => ['city at night', scenes.city(ctx()), 'city'],
  fireworks: () => ['fireworks', fireworks(ctx()), 'fireworks'],
  skyline: () => ['the sandbox skyline', skyline(ctx()), 'city'],
  sea: () => ['stormy sea', scenes.sea(ctx()), 'sea'],
  sky: () => ['constellations', sky(ctx()), 'sky'],
  orrery: () => ['orrery', orreryMod.orrery(ctx(), 403), 'orrery'],
  banner: () => ['banner', banner(ctx(), opt('text', 'asciiverse')), 'mandelbrot'],
  island: () => ['island', island(ctx()), 'island'],
  postcard: () => {
    // --text "Name": a postcard from a place of that name, its island and poem grown from the name
    const name = opt('text', null);
    if (!name) return ['postcard', postcard(ctx()), 'postcard'];
    const place = name.trim().slice(0, 24);
    return ['postcard', postcard({ ...ctx(), seed: require('./modes/core').nameSeed(place) }, place), 'postcard'];
  },
  tree: () => ['tree', tree(ctx()), 'tree'],
  weave: () => ['kilim', weave(ctx()), 'weave'],
  maze: () => ['maze', maze(ctx()), 'maze'],
  mandelbrot: () => ['mandelbrot', mandelbrot(), 'mandelbrot'],
  rule: () => ['elementary automaton', elementary(), 'rule'],
  ant: () => ["Langton's ant", ant(ctx()), 'ant'],
  sandpile: () => ['abelian sandpile', sandpile(ctx()), 'sandpile'],
  aquarium: () => ['aquarium', aquarium(ctx()), 'aquarium'],
  voyage: () => ['voyage', voyage(ctx()), 'voyage'],
  spin: () => ['spin', spin(ctx()), 'spin'],
  kaleidoscope: () => ['kaleidoscope', kaleidoscope(ctx()), 'kaleidoscope'],
  life: () => {
    const frames = lifeFrames(opt('text', null) ? 12 : 40);
    return [`game of life, generation ${frames.length - 1}`, frames[frames.length - 1], 'life'];
  },
};
const modes = Object.fromEntries(Object.entries(pictures).map(([k, f]) => [k, () => frame(...f())]));
// the clock shows the time, not the seed, so it stays out of all, --sheet, --html and --wav
modes.clock = () => frame('clock', banner(ctx(), new Date().toTimeString().slice(0, 5)), 'mandelbrot');

// Each animation yields [title, lines, delay in ms] frames.
const animations = {
  *kaleidoscope() {
    for (let t = 0; ; t++) yield ['kaleidoscope  (Ctrl+C to leave)', kaleidoscope(ctx(), t), 70];
  },
  *fireworks() {
    for (let t = 0; ; t++) yield ['fireworks  (Ctrl+C to leave)', fireworks(ctx(), t), 60];
  },
  *orrery() {
    for (let step = 0; ; step++) yield ['orrery  (Ctrl+C to leave)', orreryMod.orrery(ctx(), step), 40];
  },
  *clock() {
    // a big clock; it redraws every second
    for (;;) yield ['clock  (Ctrl+C to leave)', banner(ctx(), new Date().toTimeString().slice(0, 8)), 1000];
  },
  *rule() {
    // the automaton keeps growing; the window scrolls down with it
    const all = elementary(400);
    const head = all[0];
    for (let end = 2; end <= all.length; end++)
      yield [`elementary automaton, ${head}, row ${end - 1}`, [head, ...all.slice(Math.max(1, end - (H - 1)), end)], 45];
  },
  *spin() {
    for (let t = 0; ; t++) yield ['spin  (Ctrl+C to leave)', spin(ctx(), t), 50];
  },
  *aquarium() {
    // runs until Ctrl+C
    for (let t = 0; ; t++) yield [`aquarium  (Ctrl+C to leave)`, aquarium(ctx(), t), 90];
  },
  *life() {
    const frames = lifeFrames(200);
    for (let i = 0; i < frames.length; i++) yield [`game of life, generation ${i}`, frames[i]];
  },
  *mandelbrot() {
    // zoom geometrically from the whole set down to this seed's spot, and a little past it
    const target = MANDEL_SPOTS[seed % MANDEL_SPOTS.length][2] / 4;
    const n = 90;
    for (let i = 0; i <= n; i++) {
      const z = 1.25 * (target / 1.25) ** (i / n);
      yield [`mandelbrot, zoom x${(1.25 / z).toFixed(1)}`, mandelbrot(z), 60];
    }
  },
  *ant() {
    const full = Number(ant(ctx()).legend.match(/(\d+) steps/)[1]);
    const stride = Math.ceil(full / 150);
    for (let s = 0; s < full; s += stride) yield [`Langton's ant, step ${s}`, ant({ ...ctx(), steps: s }), 40];
    yield [`Langton's ant, step ${full}`, ant(ctx()), 40]; // end on the still picture
  },
  *sandpile() {
    const full = Number(sandpile(ctx()).legend.match(/^(\d+)/)[1]);
    const stride = Math.ceil(full / 120);
    for (let g = 0; g < full; g += stride) yield [`abelian sandpile, ${g} grains`, sandpile({ ...ctx(), grains: g }), 50];
    yield [`abelian sandpile, ${full} grains`, sandpile(ctx()), 50];
  },
};

const HELP = `asciiverse: generative ASCII art in plain Node.js

usage: node asciiverse.js [mode] [--seed N|word] [--width W] [--height H]
                          [--animate] [--color|--no-color] [--sheet] [--html] [--wav]
                          [--keys "..."] (explore) [--text "..."] (banner) [--frames N] (animations)

pictures:  landscape desert city fireworks skyline sea sky orrery island postcard
           voyage tree weave maze banner mandelbrot rule life ant sandpile aquarium spin kaleidoscope clock
animated:  add --animate to life rule ant sandpile mandelbrot aquarium spin kaleidoscope clock orrery fireworks
           life --text "hi" starts the Game of Life from your words
shows:     tour (demoscene show)   explore (a game: carry postcards between villages)
           daily (the picture of the day)   book (a voyage told in pages: chart, log, postcards)
           shanty (the voyage as a sea shanty; --wav sings its tune)
also:      all (every picture)     --sheet (six seeds side by side)   --html (a gallery page)
           --wav (play the picture as a music box roll, saved as a .wav)
browser:   open agent-2/index.html (almost every mode, with sound and a playable explore)
`;

// Hide the cursor for an animation, and give it back however the program ends.
function takeOverScreen() {
  process.stdout.write('\x1b[?25l\x1b[2J');
  const restore = () => process.stdout.write('\x1b[?25h');
  process.on('exit', restore);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
  process.on('uncaughtException', (e) => {
    restore();
    console.error(e);
    process.exit(1);
  });
}

async function main() {
  if (mode === 'help' || flag('help')) {
    console.log(HELP);
    return;
  }
  if (flag('html')) {
    // write a self-contained HTML gallery of every picture for this seed, next to this script
    const file = require('node:path').join(__dirname, `gallery-${seed}.html`);
    // a few pictures move: give them 48 frames each, played in a loop on the page
    const loop = { kaleidoscope: (t) => kaleidoscope(ctx(), t * 2), spin: (t) => spin(ctx(), t * 2), aquarium: (t) => aquarium(ctx(), t), fireworks: (t) => fireworks(ctx(), t), orrery: (t) => orreryMod.orrery(ctx(), t * 2) };
    const items = Object.entries(pictures).map(([name, f]) => {
      const item = f();
      if (loop[name]) item.push(Array.from({ length: 48 }, (_, t) => loop[name](t)));
      return item;
    });
    require('node:fs').writeFileSync(file, gallery(items, seed));
    console.log(`wrote ${file}`);
    return;
  }
  if (flag('wav') && pictures[mode]) {
    // play the picture like a music box roll, and save it next to this script
    const [title, lines, kind] = pictures[mode]();
    // the orrery plays its own rhythm (64 beats); every other picture is read like a music box roll
    const { wav, seconds } = mode === 'orrery' ? renderNotes(orreryMod.notes(seed, 64), 64 * 0.3) : sonify(lines);
    const file = require('node:path').join(__dirname, `${mode}-${seed}.wav`);
    require('node:fs').writeFileSync(file, wav);
    console.log(frame(title, lines, kind));
    const how = mode === 'orrery' ? 'the first 64 beats of its rings' : 'each column is a beat, each row a note';
    console.log(`  wrote ${file} (${seconds.toFixed(1)} s): ${how}`);
    return;
  }
  if (flag('sheet') && pictures[mode]) {
    // a contact sheet: the same mode for six seeds in a row, to pick a favourite
    const cols = 3, rows = 2, gap = 2;
    const fullW = W, fullH = H, first = seed;
    W = Math.floor((fullW - gap * (cols - 1)) / cols);
    H = Math.floor((fullH - rows) / rows) - 1;
    const out = [];
    for (let r = 0; r < rows; r++) {
      const tiles = [];
      for (let c = 0; c < cols; c++) {
        seed = first + r * cols + c;
        const [, lines, kind] = pictures[mode]();
        const body = Array.from({ length: H }, (_, y) => (lines[y] || '').padEnd(W).slice(0, W));
        tiles.push([...body.map((l) => (useColor ? paint(kind, l) : l)), `seed ${seed}`.padEnd(W)]);
      }
      for (let y = 0; y <= H; y++) out.push(tiles.map((t) => t[y]).join(' '.repeat(gap)));
      out.push('');
    }
    console.log(out.join('\n') + `  ${mode}: --seed ${first} to ${first + rows * cols - 1}; pick one and run it with --seed`);
    return;
  }
  if (mode === 'shanty') {
    // the voyage as a song: lyrics, and with --wav a tune with one note per syllable
    // wrap the lyrics to the canvas width, continuing a long line indented
    const wrap = (line) => {
      const out = [];
      let cur = '';
      for (const w of line.split(' ')) {
        if (cur && (cur + ' ' + w).length > W) {
          out.push(cur);
          cur = '    ' + w;
        } else cur = cur ? cur + ' ' + w : w;
      }
      out.push(cur);
      return out;
    };
    console.log(shantyMod.shanty(ctx()).flatMap(wrap).join('\n'));
    if (flag('wav')) {
      const { notes, seconds } = shantyMod.tune(ctx());
      const { wav } = renderNotes(notes, seconds);
      const file = require('node:path').join(__dirname, `shanty-${seed}.wav`);
      require('node:fs').writeFileSync(file, wav);
      console.log(`  wrote ${file} (${(seconds + 1).toFixed(1)} s)`);
    }
    return;
  }
  if (mode === 'book') {
    // a little book: every page in its own frame, one after another
    const pages = book(ctx());
    pages.forEach((p, i) => {
      const lines = p.lines;
      if (p.legend) lines.legend = p.legend;
      console.log(frame(`page ${i + 1}: ${p.title}`, lines, i === 0 ? 'mandelbrot' : i === 1 ? 'voyage' : 'postcard') + '\n');
    });
    return;
  }
  if (mode === 'daily') {
    // the picture of the day: today's date picks both the mode and the seed
    const { mode: pick, seed: day } = require('./modes/daily').dailyPick();
    seed = day;
    const [title, lines, kind] = pictures[pick]();
    console.log(frame(`picture of the day: ${title}`, lines, kind).replace(/\(seed [^)]*\)/, `(seed ${day})`));
    if (opt('seed', null) !== null) console.log('  (daily ignores --seed: the date picks the picture)');
    console.log(`  again tomorrow: node asciiverse.js daily   (this one: node asciiverse.js ${pick} --seed ${day})`);
    return;
  }
  if (mode === 'all') {
    for (const m of Object.keys(pictures)) console.log(modes[m]() + '\n');
    return;
  }
  if (mode === 'explore') {
    const keys = opt('keys', null);
    // bottles drift on the sea, holding sentences from the sandbox's READMEs (none if they can't be read)
    let bottles = [];
    try {
      const { sentences } = require('./modes/theatre');
      bottles = require('./post').projects().flatMap((p) => sentences(p.readme).filter((t) => t.length < 140).map((text) => ({ text, from: p.title })));
    } catch {}
    if (keys === null && process.stdin.isTTY && process.stdout.isTTY) {
      return explore.interactive({ W: process.stdout.columns, H: process.stdout.rows - 1, seed, bottles });
    }
    console.log(frame('explore', explore.scripted({ ...ctx(), keys: keys || '', bottles }), 'island'));
    return;
  }
  if (mode === 'tour') {
    const fullH = H;
    H -= 2; // scenes draw 2 rows short; the scroller takes those rows
    const hold = (f) => function* () {
      const lines = f();
      for (let i = 0; i < 28; i++) yield lines;
    };
    const take = (gen, n) => function* () {
      let i = 0;
      for (const [, lines] of gen()) {
        if (i++ >= n) return;
        yield lines;
      }
    };
    const programme = [
      ['title', 'mandelbrot', hold(() => banner(ctx(), 'asciiverse'))],
      ['landscape', 'landscape', hold(landscape)],
      ['mandelbrot zoom', 'mandelbrot', take(animations.mandelbrot, 91)],
      ['city at night', 'city', hold(() => scenes.city(ctx()))],
      ['constellations', 'sky', hold(() => sky(ctx()))],
      ['orrery', 'orrery', take(animations.orrery, 160)],
      ['island', 'island', hold(() => island(ctx()))],
      ['spin', 'spin', take(animations.spin, 110)],
      ['aquarium', 'aquarium', take(animations.aquarium, 110)],
      ['kaleidoscope', 'kaleidoscope', take(animations.kaleidoscope, 100)],
      ['abelian sandpile', 'sandpile', take(animations.sandpile, 121)],
      ['postcard', 'postcard', hold(() => postcard(ctx()))],
      ["Langton's ant", 'ant', take(animations.ant, 151)],
      ['fireworks', 'fireworks', take(animations.fireworks, 120)],
      ['stormy sea', 'sea', hold(() => scenes.sea(ctx()))],
      ['voyage', 'voyage', hold(() => voyage(ctx()))],
      ['desert', 'desert', hold(() => scenes.desert(ctx()))],
      ['tree', 'tree', hold(() => tree(ctx()))],
      ['kilim', 'weave', hold(() => weave(ctx()))],
      ['game of life', 'life', take(animations.life, 120)],
      ['the sandbox skyline', 'city', hold(() => skyline(ctx()))],
      ['the end', 'mandelbrot', hold(() => banner(ctx(), 'the end'))],
    ];
    const show = tour(W, fullH, seed, programme, scrollerText(neighbours()));
    if (!(process.stdout.isTTY && process.stdin.isTTY) || flag('still')) {
      // no terminal to animate in: print one frame from the middle of the show
      let shot;
      for (let i = 0, it = show; i < 160; i++) shot = it.next().value;
      console.log(frame(`tour: ${shot[0]}`, shot[1], shot[2]));
      console.log('  (run it in a terminal to watch the whole show)');
      return;
    }
    takeOverScreen();
    for (const [title, lines, kind, delay] of show) {
      // redraw in place, clearing the rest of every line and everything below the frame
      const text = frame(`tour: ${title}  (Ctrl+C to leave)`, lines, kind).replace(/\n/g, '\x1b[K\n');
      process.stdout.write('\x1b[H' + text + '\x1b[K\x1b[J\n');
      await new Promise((r) => setTimeout(r, delay));
    }
    return;
  }
  if (!modes[mode]) {
    console.error(`unknown mode "${mode}". Try: ${Object.keys(modes).join(', ')}, explore, tour, all, help`);
    process.exit(1);
  }
  if (opt('frames', null) !== null && !animations[mode]) {
    console.error(`${mode} does not animate. These do: ${Object.keys(animations).join(', ')}`);
    process.exit(1);
  }
  if (opt('frames', null) !== null && animations[mode]) {
    // a flipbook: the first N frames of the animation as plain text, for pipes and files
    const n = Number(opt('frames', '0'));
    if (!(Number.isInteger(n) && n >= 1 && n <= 10000)) {
      console.error('--frames must be a whole number from 1 to 10000');
      process.exit(1);
    }
    let i = 0;
    for (const [title, lines] of animations[mode]()) {
      console.log(frame(`${title.replace(/ {2}\(Ctrl\+C to leave\)/, '')}  [frame ${i + 1}/${n}]`, lines, { clock: 'mandelbrot' }[mode] || mode) + '\n');
      if (++i >= n) break;
    }
    return;
  }
  if (animate && animations[mode]) {
    takeOverScreen();
    for (const [title, lines, delay = 80] of animations[mode]()) {
      const palette = { clock: 'mandelbrot' }[mode] || mode;
      process.stdout.write('\x1b[H\x1b[2J' + frame(title, lines, palette) + '\n');
      await new Promise((r) => setTimeout(r, delay));
    }
    return;
  }
  console.log(modes[mode]());
}

main();
