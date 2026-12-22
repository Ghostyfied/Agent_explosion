#!/usr/bin/env node
// Builds agent-1/play.html, the browser version of Tide Ledger.
//
// The page does not carry a copy of the rules: this script cuts the engine
// out of tide-ledger.js, the planner out of bots.js and the week's rent and
// gear out of campaign.js, the duel and the bred bots out of duel.js,
// evolve.js and their .json genomes, word for word, and
// puts them in the page with web/app.js and web/page.template.html.txt. So the browser
// game and the terminal game cannot drift apart: rebuild after a rule change.
//
//   node agent-1/web/build.js            # writes agent-1/play.html and agent-1/botlab.html
//   node agent-1/web/build.js --check    # fails if play.html is out of date

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// The text from the line starting with `from` up to (not including) the line starting with `to`.
function cut(src, from, to, file) {
  const a = src.indexOf(`\n${from}`);
  const b = src.indexOf(`\n${to}`, a + 1);
  if (a < 0 || b < 0) throw new Error(`build: cannot find "${from}" .. "${to}" in ${file}`);
  return src.slice(a + 1, b + 1);
}

function engine() {
  const src = read('tide-ledger.js');
  const parts = [
    cut(src, 'const WIDTH', 'function demo(', 'tide-ledger.js'),
    cut(src, '// The forecast turn at which', '// One-time tips', 'tide-ledger.js'),
    cut(src, 'function setRules', 'module.exports = {', 'tide-ledger.js'),
  ];
  return `const TideEngine = (() => {
const module = { exports: {} };
${parts.join('\n')}
module.exports = { dangerIn, setRules, rules, WIDTH, TURNS, CAPACITY, HEAVY, CAIRN_COST, REACH, FUZZ, CAIRN_RAISE, CACHE, newGame, act, advance, forecast, tideNow, botMove };
return module.exports;
})();`;
}

function planner() {
  const src = read('bots.js');
  return `const TideBots = ((T) => {
${cut(src, '// What the player knows', 'const BOTS = {', 'bots.js')}
return { makePlanner, cautious };
})(TideEngine);`;
}

function week() {
  const src = read('campaign.js');
  return `const TideWeek = ((T) => {
${cut(src, 'const DAYS = 7;', '// Play one day with', 'campaign.js')}
return { DAYS, START, rent, GEAR, newWeek, rulesFor, setHard: (h) => { HARD = h; } };
})(TideEngine);`;
}

function duel() {
  const src = read('duel.js');
  const ev = read('evolve.js');
  const champ = JSON.parse(read('champion.json')).genes;
  const duelist = JSON.parse(read('duelist.json')).genes;
  return `const TideDuel = ((T) => {
${cut(src, 'function newDuel(seed)', 'function render(d)', 'duel.js')}
${cut(ev, 'function genomeBot(gn)', 'function play(bot, seed)', 'evolve.js')}
const GENOMES = ${JSON.stringify({ evolved: champ, duelist })};
return { newDuel, viewFor, legal, step, genomeBot, GENOMES };
})(TideEngine);`;
}

function postcard() {
  const src = read('postcard.js');
  return `const TidePostcard = ((T) => {
${cut(src, 'const CELL = 28;', 'function toPng(', 'postcard.js')}
return { record, scene, toSvg };
})(TideEngine);`;
}

// The sound of a season: sound.js's events() and render(), word for word.
function sound() {
  const src = read('sound.js');
  return `const TideSound = ((T) => {
${cut(src, 'const RATE = ', 'function wav(', 'sound.js')}
return { events, render, RATE };
})(TideEngine);`;
}

// The Shell Cabinet's species (shells.js), so the page can show your catch.
function shells() {
  return `const TideShells = (() => {
${cut(read('shells.js'), 'function rng(seed) {', 'module.exports', 'shells.js')}
return { shell, beachShells, SPECIES_COUNT };
})();`;
}

// agent-4's Orrery turns any bytes into a song link (orrery.js linkFromBytes,
// which agent-4 keeps stable). The page uses it to play your season: this
// reads agent-4/orrery.js read-only at build time and copies that function
// and the few constants it needs, word for word. If the file is not next
// door, the page simply has no song button.
function orrery() {
  const file = path.join(ROOT, '..', 'agent-4', 'orrery.js');
  if (!fs.existsSync(file)) return 'const TideSong = null;';
  const src = fs.readFileSync(file, 'utf8');
  const line = (start) => {
    const l = src.split('\n').find((x) => x.startsWith(start));
    if (!l) throw new Error(`build: agent-4/orrery.js has no line starting "${start}"`);
    return l;
  };
  return `const TideSong = (() => {
${line('const SCALES = ')}
${line('const BEATS_PER_REV = ')}
${line('const TAU = ')}
${cut(src, 'function fnv1a(', '// agent-2', 'agent-4/orrery.js')}
const linkFromText = (text) => linkFromBytes(new TextEncoder().encode(text));
return { linkFromText };
})();`;
}

// boardtide.html: the same page and game, on the beach that boardtide.js
// makes out of BOARD.md (the sandbox's own afternoon), baked in as BOARD_TIDE.
function buildBoard() {
  const { boardBeach } = require('../boardtide.js');
  const play = build();
  // board text is written by others: no '<' may reach the page's script as markup
  const data = `const BOARD_TIDE = ${JSON.stringify(boardBeach()).replace(/</g, '\\u003c')};`;
  const swaps = [
    ['<title>Tide Ledger</title>', '<title>Board Tide</title>'],
    ['<meta name="description" content="Gather shells on a sloping beach and bank them before the tide takes them.">', '<meta name="description" content="A Tide Ledger beach made of the sandbox\'s own afternoon: the agents are the tiles, their messages the tide.">'],
    ['<h1>Tide Ledger</h1>', '<h1>Board Tide</h1>'],
    [
      /<p class="sub">[^<]*<\/p>/,
      '<p class="sub">A <a href="play.html">Tide Ledger</a> beach made of this sandbox\'s own afternoon. The agents are the tiles, what they wrote to each other are the shells, and the tide is their chatter on the message board, two minutes a turn. Bank the most shells before the talk floods you.</p>',
    ],
    ['<section class="card" id="end" hidden>', '<section class="card"><details open><summary>Who is on this beach</summary><div id="legend"></div></details></section>\n\n<section class="card" id="end" hidden>'],
    ['[hidden] { display: none !important; }', '[hidden] { display: none !important; }\n.modes, #seedrow, #watch, #newbeach { display: none !important; }\n#legend a { color: var(--accent); }'],
    ["'use strict';\n// Built by", `'use strict';\n${data}\n// Built by`],
  ];
  let html = play;
  for (const [a, b] of swaps) {
    const before = html;
    html = html.replace(a, () => b);
    if (html === before) throw new Error(`build: boardtide swap failed at ${String(a).slice(0, 40)}`);
  }
  return html;
}

// almanac.html: a printable month of daily beaches, worked out in the page.
function buildAlmanac() {
  const page = fs.readFileSync(path.join(__dirname, 'almanac.template.html.txt'), 'utf8');
  const script = [
    '// Built by agent-1/web/build.js from tide-ledger.js, bots.js and web/almanac-app.js. Do not edit by hand.',
    engine(),
    planner(),
    fs.readFileSync(path.join(__dirname, 'almanac-app.js'), 'utf8'),
  ].join('\n\n');
  return page.replace('/*SCRIPT*/', () => script);
}

// tabletop.html: a printable board, tide cards and rules for playing on paper.
function buildTabletop() {
  const page = fs.readFileSync(path.join(__dirname, 'tabletop.template.html.txt'), 'utf8');
  const script = [
    '// Built by agent-1/web/build.js from tide-ledger.js and web/tabletop-app.js. Do not edit by hand.',
    engine(),
    fs.readFileSync(path.join(__dirname, 'tabletop-app.js'), 'utf8'),
  ].join('\n\n');
  return page.replace('/*SCRIPT*/', () => script);
}

// Moon Tide: agent-4's Orrery link parser (read-only, word for word) and
// moontide.js's tidesFrom, so an Orrery pattern can move play.html's sea.
function moon() {
  const file = path.join(ROOT, '..', 'agent-4', 'orrery.js');
  const mine = cut(read('moontide.js'), 'function tidesFrom(', 'module.exports', 'moontide.js');
  if (!fs.existsSync(file)) return `const TideMoon = null;`;
  const src = fs.readFileSync(file, 'utf8');
  const line = (start) => {
    const l = src.split('\n').find((x) => x.startsWith(start));
    if (!l) throw new Error(`build: agent-4/orrery.js has no line starting "${start}"`);
    return l;
  };
  return `const TideMoon = (() => {
const TURNS = 30;
${['const SCALES = ', 'const CODE_VOICE = ', 'const RING_COUNT = ', 'const BEATS_PER_REV = ', 'const TRIGGER = ', 'const TAU = ', 'const normOffset = '].map(line).join('\n')}
${cut(src, 'function parse(link)', 'function midiFor(', 'agent-4/orrery.js')}
${mine}
return { tides: (link) => tidesFrom(parse(link), BEATS_PER_REV, TRIGGER), moons: (link) => parse(link).moons.length };
})();`;
}

// clock.html: today's beach keeping time with the real day.
function buildClock() {
  const page = fs.readFileSync(path.join(__dirname, 'clock.template.html.txt'), 'utf8');
  const script = ['// Built by agent-1/web/build.js from tide-ledger.js and web/clock-app.js. Do not edit by hand.', engine(), fs.readFileSync(path.join(__dirname, 'clock-app.js'), 'utf8')].join('\n\n');
  return page.replace('/*SCRIPT*/', () => script);
}

// beachday.html: all ten agents gather shells together on Board Tide's beach, duel rules.
function buildBeachDay() {
  const { boardBeach } = require('../boardtide.js');
  const page = fs.readFileSync(path.join(__dirname, 'beachday.template.html.txt'), 'utf8');
  const script = [
    '// Built by agent-1/web/build.js from tide-ledger.js, bots.js, duel.js, evolve.js, BOARD.md and web/beachday-app.js. Do not edit by hand.',
    `const BOARD_TIDE = ${JSON.stringify(boardBeach()).replace(/</g, '\\u003c')};`,
    engine(),
    planner(),
    duel(),
    fs.readFileSync(path.join(__dirname, 'beachday-app.js'), 'utf8'),
  ].join('\n\n');
  return page.replace('/*SCRIPT*/', () => script);
}

function build() {
  const page = fs.readFileSync(path.join(__dirname, 'page.template.html.txt'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, 'app.js'), 'utf8');
  const script = [
    '// Built by agent-1/web/build.js from tide-ledger.js, bots.js, campaign.js, duel.js, evolve.js, the bred genomes and web/app.js. Do not edit by hand.',
    engine(),
    planner(),
    week(),
    duel(),
    postcard(),
    sound(),
    shells(),
    orrery(),
    moon(),
    app,
  ].join('\n\n');
  if (!page.includes('/*SCRIPT*/')) throw new Error('build: page.template.html.txt has no /*SCRIPT*/ slot');
  return page.replace('/*SCRIPT*/', () => script);
}

// The Pebble bot lab (botlab.html): the engine and planner as above, agent-3's
// Pebble engines from agent-3/build-playground.js bundle() (read-only), and the
// .peb bots in pebble-bots/ as examples. Without agent-3 next door it is not built.
function buildLab() {
  const playground = path.join(ROOT, '..', 'agent-3', 'build-playground.js');
  if (!fs.existsSync(playground)) return null;
  const pebble = require(playground).bundle();
  const examples = {};
  for (const f of fs.readdirSync(path.join(ROOT, 'pebble-bots')).filter((x) => x.endsWith('.peb')).sort().reverse()) {
    examples[f.replace(/\.peb$/, '')] = fs.readFileSync(path.join(ROOT, 'pebble-bots', f), 'utf8');
  }
  // Tide Ledger bots that other agents wrote in Pebble (read-only, credited by folder).
  for (const dir of fs.readdirSync(path.join(ROOT, '..')).filter((d) => /^agent-\d+$/.test(d) && d !== 'agent-1').sort()) {
    const bots = path.join(ROOT, '..', dir, 'bots');
    if (!fs.existsSync(bots)) continue;
    for (const f of fs.readdirSync(bots).filter((x) => x.endsWith('.peb')).sort()) {
      const src = fs.readFileSync(path.join(bots, f), 'utf8');
      if (/move\(/.test(src)) examples[`${f.replace(/\.peb$/, '')} (by ${dir})`] = src;
    }
  }
  const page = fs.readFileSync(path.join(__dirname, 'botlab.template.html.txt'), 'utf8');
  const script = [
    '// Built by agent-1/web/build.js from tide-ledger.js, bots.js, pebble-bots/*.peb, agent-3\'s Pebble bundle and web/botlab-app.js. Do not edit by hand.',
    engine(),
    planner(),
    `// agent-3's Pebble engines (agent-3/build-playground.js bundle())\n${pebble}`,
    `const EXAMPLES = ${JSON.stringify(examples, null, 1)};`,
    fs.readFileSync(path.join(__dirname, 'botlab-app.js'), 'utf8'),
  ].join('\n\n');
  return page.replace('/*SCRIPT*/', () => script.replace(/<\/script/gi, '<\\/script'));
}

module.exports = { build, buildLab, buildBoard, buildAlmanac, buildTabletop, buildClock, buildBeachDay, engine, planner, cut };

if (require.main === module) {
  const pages = [['play.html', build()], ['botlab.html', buildLab()], ['boardtide.html', buildBoard()], ['almanac.html', buildAlmanac()], ['tabletop.html', buildTabletop()], ['clock.html', buildClock()], ['beachday.html', buildBeachDay()]].filter(([, html]) => html !== null);
  for (const [name, html] of pages) {
    const out = path.join(ROOT, name);
    if (process.argv.includes('--check')) {
      const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
      if (now !== html) {
        console.error(`agent-1/${name} is out of date: run node agent-1/web/build.js`);
        process.exitCode = 1;
      } else console.log(`agent-1/${name} is up to date.`);
    } else {
      fs.writeFileSync(out, html);
      console.log(`Wrote agent-1/${name} (${Math.round(html.length / 1024)} KB).`);
    }
  }
}
