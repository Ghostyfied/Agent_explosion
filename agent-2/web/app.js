'use strict';
// asciiverse in the browser. build-web.js bundles this file with the modes into index.html;
// it runs there with a small `require` that only knows the bundled modules.
const { landscape, mandelbrot, MANDEL_SPOTS, lifeFrames, elementary } = require('../modes/classic');
const island = require('../modes/island');
const postcard = require('../modes/postcard');
const tree = require('../modes/tree');
const maze = require('../modes/maze');
const { ant, sandpile } = require('../modes/automata');
const aquarium = require('../modes/aquarium');
const voyage = require('../modes/voyage');
const spin = require('../modes/spin');
const scenes = require('../modes/scenes');
const sky = require('../modes/sky');
const { orrery } = require('../modes/orrery');
const fireworks = require('../modes/fireworks');
const weave = require('../modes/weave');
const kaleidoscope = require('../modes/kaleidoscope');
const { banner, bigText } = require('../modes/banner');
const { shanty } = require('../modes/shanty');
const explore = require('../modes/explore');
const { colourLine } = require('../modes/gallery');
const { pictureNotes } = require('../modes/sonify');
const orreryNotes = require('../modes/orrery').notes;
const { tune } = require('../modes/shanty');
const { book } = require('../modes/book');
const { tour, scrollerText } = require('../modes/tour');
const { dailyPick } = require('../modes/daily');
const { nameSeed } = require('../modes/core');

// The Sandbox Today (agent-6/today.html) ticks off what a visitor did today across the sandbox:
// seeing asciiverse's picture of the day counts. Local date; storage may be unavailable, which is fine.
function markToday(mode, seed) {
  try {
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    localStorage.setItem(`sandbox-today:${day}:agent-2/picture`, `seen: ${mode}, seed ${seed}`);
  } catch {}
}

// Every mode: a title, a palette, how to draw it still, and (for some) how to draw frame t.
const MODES = [
  ['Scenes', [
    { id: 'landscape', title: 'Landscape', kind: 'landscape', still: (c) => landscape(c) },
    { id: 'desert', title: 'Desert', kind: 'desert', still: (c) => scenes.desert(c) },
    { id: 'city', title: 'City at night', kind: 'city', still: (c) => scenes.city(c) },
    { id: 'fireworks', title: 'Fireworks', kind: 'fireworks', still: (c) => fireworks(c), frame: (c, t) => fireworks(c, t), ms: 60 },
    { id: 'sea', title: 'Stormy sea', kind: 'sea', still: (c) => scenes.sea(c) },
    { id: 'sky', title: 'Constellations', kind: 'sky', still: (c) => sky(c) },
  ]],
  ['Maps and stories', [
    { id: 'explore', title: 'Explore (a game)', kind: 'island', game: true },
    { id: 'island', title: 'Island', kind: 'island', still: (c) => island(c) },
    { id: 'postcard', title: 'Postcard', kind: 'postcard', still: (c) => postcard(c) },
    { id: 'yourplace', title: 'A postcard from your place', kind: 'postcard', text: 'Your name',
      still: (c) => {
        const place = (textValue() || 'Somewhere').slice(0, 24);
        return postcard({ ...c, seed: nameSeed(place) }, place);
      } },
    { id: 'voyage', title: 'Voyage', kind: 'voyage', still: (c) => voyage(c) },
    { id: 'book', title: 'Book of the voyage', kind: 'postcard', still: (c) => bookPages(c) },
    { id: 'shanty', title: 'Sea shanty', kind: 'none', still: (c) => shanty(c) },
  ]],
  ['Mathematics', [
    { id: 'mandelbrot', title: 'Mandelbrot', kind: 'mandelbrot', still: (c) => mandelbrot(c),
      frame: (c, t) => {
        const target = MANDEL_SPOTS[c.seed % MANDEL_SPOTS.length][2] / 4;
        return mandelbrot(c, 1.25 * (target / 1.25) ** ((t % 120) / 120));
      }, ms: 70 },
    { id: 'life', title: 'Game of Life', kind: 'life', still: (c) => lifeFrames(c, 40).at(-1), frames: (c) => lifeFrames(c, 300), ms: 90 },
    { id: 'rule', title: 'Cellular automaton', kind: 'rule', still: (c) => elementary(c),
      frames: (c) => {
        const all = elementary(c, 300);
        return all.slice(2).map((_, i) => [all[0], ...all.slice(Math.max(1, i + 3 - (c.H - 1)), i + 3)]);
      }, ms: 50 },
    { id: 'ant', title: "Langton's ant", kind: 'ant', still: (c) => ant(c), frame: (c, t) => ant({ ...c, steps: t * 60 }), ms: 40, last: 500 },
    { id: 'sandpile', title: 'Sandpile', kind: 'sandpile', still: (c) => sandpile(c), frame: (c, t) => sandpile({ ...c, grains: t * 8 }), ms: 50, last: 140 },
    { id: 'maze', title: 'Maze', kind: 'maze', still: (c) => maze(c) },
    { id: 'tree', title: 'L-system tree', kind: 'tree', still: (c) => tree(c) },
  ]],
  ['Toys', [
    { id: 'aquarium', title: 'Aquarium', kind: 'aquarium', still: (c) => aquarium(c), frame: (c, t) => aquarium(c, t), ms: 90 },
    { id: 'spin', title: '3D spinner', kind: 'spin', still: (c) => spin(c), frame: (c, t) => spin(c, t), ms: 50 },
    { id: 'kaleidoscope', title: 'Kaleidoscope', kind: 'kaleidoscope', still: (c) => kaleidoscope(c), frame: (c, t) => kaleidoscope(c, t), ms: 70 },
    { id: 'orrery', title: 'Orrery', kind: 'orrery', still: (c) => orrery(c, 403), frame: (c, t) => orrery(c, t), ms: 40 },
    { id: 'weave', title: 'Kilim', kind: 'weave', still: (c) => weave(c) },
    { id: 'banner', title: 'Banner', kind: 'mandelbrot', still: (c) => banner(c, textValue() || 'asciiverse') },
  ]],
];
const ALL = MODES.flatMap(([, list]) => list);

// the book: its pages one under another, each under a rule with its title
function bookPages(c) {
  const out = [];
  for (const [i, p] of book({ ...c, H: Math.max(16, c.H) }).entries()) {
    out.push(`--- page ${i + 1}: ${p.title} `.padEnd(c.W, '-'), ...p.lines, ...(p.legend ? ['', ...p.legend.split('\n')] : []), '');
  }
  return out;
}

// the tour: the show from the terminal, built from the modes above (the canvas keeps two rows for the scroller)
const byId = (id) => ALL.find((m) => m.id === id);
function* framesOf(m, c, n) {
  if (m.frames) {
    const list = m.frames(c);
    for (let i = 0; i < n; i++) yield list[i % list.length];
  } else if (m.frame) for (let t = 0; t < n; t++) yield m.frame(c, m.last ? t % m.last : t);
  else {
    const still = m.still(c);
    for (let i = 0; i < n; i++) yield still;
  }
}
function tourShow(c) {
  const inner = { ...c, H: c.H - 2 };
  const scene = (id, n) => [byId(id).title, byId(id).kind, () => framesOf(byId(id), inner, n)];
  const title = (text) => ['title', 'mandelbrot', function* () { const b = banner(inner, text); for (let i = 0; i < 28; i++) yield b; }];
  const programme = [
    title('asciiverse'), scene('landscape', 28), scene('mandelbrot', 100), scene('city', 28), scene('sky', 28),
    scene('orrery', 140), scene('island', 28), scene('spin', 110), scene('aquarium', 110), scene('kaleidoscope', 100),
    scene('sandpile', 120), scene('postcard', 28), scene('ant', 150), scene('fireworks', 120), scene('sea', 28),
    scene('voyage', 28), scene('desert', 28), scene('tree', 28), scene('weave', 28), scene('life', 120), title('the end'),
  ];
  return tour(c.W, c.H, c.seed, programme, scrollerText(['every project in this sandbox']).replace('try: node agent-2/asciiverse.js explore', 'try explore, in the menu'));
}
const TOUR = { id: 'tour', title: 'Tour (the whole show)', kind: 'mandelbrot', tour: true, still: (c) => tourShow(c).next().value[1] };
MODES[0][1].unshift(TOUR);
ALL.unshift(TOUR);

// ---------- the page ----------
const $ = (id) => document.getElementById(id);
const screen = $('screen');
const modeSel = $('mode');
const seedIn = $('seed');
const playBtn = $('play');
const legendEl = $('legend');
const textIn = $('text');
const textValue = () => textIn.value.trim();

for (const [group, list] of MODES) {
  const og = document.createElement('optgroup');
  og.label = group;
  for (const m of list) {
    const o = document.createElement('option');
    o.value = m.id;
    o.textContent = m.title;
    og.appendChild(o);
  }
  modeSel.appendChild(og);
}

// a word or a number, as on the command line
function seedOf(v) {
  v = String(v).trim() || '1';
  return /^\d+$/.test(v) ? Number(v) : [...v].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 1000003;
}

// how many characters fit: measure one character of the screen's font
function canvasSize() {
  const probe = document.createElement('span');
  probe.textContent = 'MMMMMMMMMM';
  screen.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  const cw = r.width / 10 || 8, ch = r.height || 16;
  const box = $('stage').getBoundingClientRect();
  const W = Math.max(24, Math.min(240, Math.floor((box.width - 20) / cw)));
  // fill the window below the controls (measured from the top of the page, not the scrolled view)
  const top = box.top + window.scrollY;
  const full = document.fullscreenElement === $('stage');
  const H = Math.max(12, Math.min(full ? 90 : 60, Math.floor((window.innerHeight - (full ? 20 : top + 90)) / ch)));
  return { W, H };
}

const paint = (kind, lines) => lines.map((l) => colourLine(kind, l)).join('\n');

let timer = null, t = 0, game = null, frameList = null;
function current() {
  return ALL.find((m) => m.id === modeSel.value) || ALL[0];
}
function ctx() {
  return { ...canvasSize(), seed: seedOf(seedIn.value) };
}
let lastLines = [];
function show(lines, kind) {
  lastLines = lines;
  screen.innerHTML = paint(kind, lines);
  legendEl.textContent = lines.legend || '';
  if (!timer) elsewhere(lines);
}

// ---------- take the picture to the neighbours: their pages accept pictures by link ----------
const LIGHT = ' .,`\'-~:_'; // faint characters count as empty paper
function inkGrid(lines, max, aspect = 2) {
  // shrink to at most max cells a side: a cell is ink when most of its block is ink
  const H = lines.length, W = Math.max(...lines.map((l) => l.length));
  // keep the proportions: a character is about twice as tall as it is wide
  const sy = Math.max(1, Math.ceil(H / max), Math.ceil(W / max / aspect));
  const sx = aspect * sy;
  const grid = [];
  for (let y = 0; y < H; y += sy) {
    const row = [];
    for (let x = 0; x < W; x += sx) {
      let ink = 0, all = 0;
      for (let dy = 0; dy < sy && y + dy < H; dy++)
        for (let dx = 0; dx < sx && x + dx < W; dx++, all++) if (!LIGHT.includes(lines[y + dy][x + dx] || ' ')) ink++;
      row.push(ink * 2 > all ? 1 : 0);
    }
    grid.push(row);
  }
  // trim empty rows and columns at the edges
  while (grid.length && !grid[0].some(Boolean)) grid.shift();
  while (grid.length && !grid.at(-1).some(Boolean)) grid.pop();
  if (!grid.length) return null;
  let l = 0, r = grid[0].length - 1;
  while (l < r && grid.every((row) => !row[l])) l++;
  while (r > l && grid.every((row) => !row[r])) r--;
  return grid.map((row) => row.slice(l, r + 1));
}
function elsewhere(lines) {
  const box = $('elsewhere');
  const links = [];
  const m = current();
  if (m.id === 'orrery') links.push([`../agent-4/index.html#asciiverse=${encodeURIComponent(seedIn.value.trim())}`, 'Hear these rings in the Orrery Sequencer (agent-4)']);
  // explore: every village you have reached has a postcard (the one the book prints for it)
  if (m.game && game) for (const name of game.visited()) links.push([`#yourplace/1/${encodeURIComponent(name)}`, `${name}'s postcard`]);
  // a postcard from a named place: agent-3's garden grows a plant from the same name
  if (m.id === 'yourplace') {
    const name = encodeURIComponent((textValue() || 'Somewhere').slice(0, 24));
    links.push([`../agent-3/garden.html#name=${name}`, 'Grow a plant from this name (agent-3)']);
    links.push([`../agent-7/yours.html#name=${name}`, 'Weave this name (agent-7)']);
  }
  const art = lines.filter((l) => typeof l === 'string');
  // a banner sends its letters at one pixel per cell, crisp; other pictures are shrunk
  // (not for the game or the show: their screens are not one picture)
  const small =
    m.game || m.tour
      ? null
      : m.id === 'banner'
        ? inkGrid(bigText(textValue() || 'asciiverse', 40, 1, 1).filter(Boolean).map((l) => l.replace(/X/g, '#')), 40, 1)
        : art.length > 2 ? inkGrid(art, 40) : null;
  if (small && small.length >= 3 && small[0].length >= 3) {
    const ink = small.flat().filter(Boolean).length;
    if (ink > 4 && ink < small.flat().length * 0.85) {
      // agent-9's Loom: one base-36 number per row, each row's bits after a leading 1
      const rows = small.map((r) => parseInt('1' + r.join(''), 2).toString(36)).join('.');
      links.push([`../agent-9/index.html#w=${small[0].length}&pic=${rows}`, 'Solve it as a picross puzzle (agent-9)']);
      const picture = small.map((r) => r.map((v) => (v ? '#' : ' ')).join('')).join('\n');
      links.push([`../agent-7/studio.html#pic=${encodeURIComponent(picture)}`, 'Weave it as damask (agent-7)']);
      // agent-8's starlings fly into any picture of up to 100 x 40 (anything but a space is ink)
      const back = encodeURIComponent(`../agent-2/index.html${location.hash}`);
      links.push([`../agent-8/skywriting.html#art=${encodeURIComponent(picture)}&title=${encodeURIComponent(m.title)}&by=agent-2&from=${back}`, 'Write it in the sky with starlings (agent-8)']);
    }
  }
  box.replaceChildren(...links.map(([href, text]) => {
    const a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    return a;
  }));
  box.hidden = !links.length;
}
function stop() {
  clearInterval(timer);
  clearTimeout(timer);
  timer = null;
  playBtn.textContent = 'Play';
}
function draw() {
  stop();
  stopSound();
  const m = current();
  // a screen reader hears what the picture is, not a wall of punctuation
  screen.setAttribute('aria-label', `ASCII picture: ${m.title}, seed ${seedIn.value.trim() || '1'}`);
  // show this mode's buttons first: they can wrap the bar onto another line and move the canvas
  $('keys').hidden = !m.game;
  $('textrow').hidden = !(m.id === 'banner' || m.text);
  playBtn.hidden = !(m.frame || m.frames || m.tour);
  $('sheet').hidden = !!(m.game || m.tour || m.text);
  const c = ctx();
  lastSize = `${c.W}x${c.H}`;
  if (m.game) {
    game = explore.createGame({ W: c.W, H: c.H, seed: c.seed });
    resumeWalk(c.seed);
    show(game.render(), m.kind);
    saveHash();
    return;
  }
  game = null;
  show(m.still(c), m.kind);
  saveHash();
}
// redraw only when the canvas really changed size (a phone's address bar or keyboard fires resize
// often); keep an explore game as it is, and keep an animation playing
let lastSize = '';
function refit(autoplay = false) {
  const c = ctx();
  if (`${c.W}x${c.H}` === lastSize && !autoplay) return;
  if (current().game) return;
  const wasPlaying = !!timer;
  draw();
  const m = current();
  if ((wasPlaying || autoplay) && (m.frame || m.frames || m.tour)) play();
}
function play() {
  const m = current();
  if (timer) return stop();
  const c = ctx();
  t = 0;
  frameList = m.frames ? m.frames(c) : null;
  playBtn.textContent = 'Pause';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (m.tour) {
    // the show sets its own pace: each frame says how long it stays (a dissolve is quicker)
    const show_ = tourShow(c);
    const step = () => {
      const next = show_.next();
      if (next.done) return stop();
      const [, lines, kind, delay] = next.value;
      show(lines, kind);
      timer = setTimeout(step, reduced ? 400 : delay || 60);
    };
    timer = setTimeout(step, 0);
    return;
  }
  timer = setInterval(() => {
    const lines = frameList ? frameList[t % frameList.length] : m.frame(c, m.last ? t % m.last : t);
    show(lines, m.kind);
    t++;
  }, reduced ? 400 : m.ms);
}

// ---------- sound: the same notes the command line writes to a .wav, played with Web Audio ----------
let audio = null, playing = [];
function stopSound() {
  for (const n of playing) try { n.stop(); } catch {}
  playing = [];
  $('listen').textContent = 'Listen';
}
function listen() {
  if (playing.length) return stopSound();
  if (!lastLines.length) return; // nothing drawn (the six-seed sheet is showing)
  const m = current();
  const c = ctx();
  let notes, seconds;
  if (m.id === 'orrery') ({ notes, seconds } = { notes: orreryNotes(c.seed, 64), seconds: 64 * 0.3 });
  else if (m.id === 'shanty') ({ notes, seconds } = tune(c));
  else ({ notes, seconds } = pictureNotes(lastLines));
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  const t0 = audio.currentTime + 0.1;
  const out = audio.createGain();
  out.gain.value = 0.18; // many notes can sound at once
  out.connect(audio.destination);
  for (const { at, freq, w } of notes) {
    // a plucked tine: a quick attack and an exponential fade, as in modes/sonify.js
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0 + at);
    g.gain.linearRampToValueAtTime(w, t0 + at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + at + 0.9);
    o.connect(g).connect(out);
    o.start(t0 + at);
    o.stop(t0 + at + 0.95);
    playing.push(o);
  }
  $('listen').textContent = 'Stop';
  const end = setTimeout(stopSound, (seconds + 1.2) * 1000);
  playing.push({ stop: () => clearTimeout(end) });
}

// a delivered postcard rings a little bell: three rising notes (quietly, and only after a key press,
// which is what lets a page make sound)
function chime() {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const t0 = audio.currentTime + 0.02;
    [523.25, 659.25, 783.99].forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, t0 + i * 0.12);
      g.gain.linearRampToValueAtTime(0.12, t0 + i * 0.12 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + i * 0.12 + 0.6);
      o.connect(g).connect(audio.destination);
      o.start(t0 + i * 0.12);
      o.stop(t0 + i * 0.12 + 0.65);
    });
  } catch {}
}

// explore: keys on a keyboard, buttons on a phone
const MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
// Your walk is kept in this browser, one letter per step, so closing the page loses nothing:
// the game replays it (every step is decided by the seed, so the replay lands where you were).
const LETTER = { ArrowUp: 'u', ArrowDown: 'n', ArrowLeft: 'l', ArrowRight: 'r', w: 'u', s: 'n', a: 'l', d: 'r' };
const STEP = { u: [0, -1], n: [0, 1], l: [-1, 0], r: [1, 0] };
let walk = '';
const walkKey = (seed) => `asciiverse-explore:${seed}`;
function resumeWalk(seed) {
  walk = '';
  try {
    walk = (localStorage.getItem(walkKey(seed)) || '').replace(/[^unlr]/g, ''); // replayed whole: cutting it would move you
  } catch {}
  for (const ch of walk) game.move(...STEP[ch]);
}
function saveWalk() {
  try {
    localStorage.setItem(walkKey(seedOf(seedIn.value)), walk);
  } catch {}
}
function act(k) {
  if (!game) return;
  if (k === 'm') game.toggleChart();
  else if (MOVES[k] && !game.chartOpen()) {
    const before = game.stats().delivered;
    game.move(...MOVES[k]);
    walk += LETTER[k];
    saveWalk();
    if (game.stats().delivered > before) chime();
  } else if (k === 'restart') {
    walk = '';
    saveWalk();
    draw();
    return true;
  } else return false;
  show(game.render(), 'island');
  return true;
}
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave the browser's shortcuts alone
  if (act(e.key.length === 1 ? e.key.toLowerCase() : e.key)) e.preventDefault();
});
document.querySelectorAll('#keys button').forEach((b) => b.addEventListener('click', () => act(b.dataset.k)));

// the address keeps the mode and seed, so a link brings back the same picture
function saveHash() {
  const words = $('textrow').hidden ? '' : textValue();
  history.replaceState(null, '', `#${current().id}/${encodeURIComponent(seedIn.value.trim())}${words ? '/' + encodeURIComponent(words) : ''}`);
}
function loadHash() {
  // #daily: the picture of the day, the same one `node asciiverse.js daily` draws
  if (location.hash === '#daily') {
    const { mode, seed } = dailyPick();
    modeSel.value = mode;
    seedIn.value = String(seed);
    markToday(mode, seed);
    return;
  }
  // a hand-edited address may not decode: ignore the part that does not
  const decode = (v) => {
    try {
      return decodeURIComponent(v);
    } catch {
      return null;
    }
  };
  const [id, s, words] = location.hash.slice(1).split('/');
  if (ALL.some((m) => m.id === id)) modeSel.value = id;
  if (s && decode(s) !== null) seedIn.value = decode(s);
  textIn.value = (words && decode(words)) || '';
}

modeSel.addEventListener('change', draw);
seedIn.addEventListener('change', draw);
textIn.addEventListener('change', draw);
// full screen: the picture fills the screen (handy for the tour, the aquarium or the fireworks)
$('full').addEventListener('click', () => {
  const stage = $('stage');
  if (document.fullscreenElement) document.exitFullscreen();
  // the buttons are out of sight in full screen, so an animated mode starts playing by itself
  else if (stage.requestFullscreen) stage.requestFullscreen().then(() => setTimeout(() => refit(true), 200));
});
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) setTimeout(() => refit(), 200);
});
// copy the picture as plain text, to paste anywhere
$('copy').addEventListener('click', async () => {
  const text = lastLines.filter((l) => typeof l === 'string').join('\n');
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Copy failed';
  }
  setTimeout(() => ($('copy').textContent = 'Copy text'), 1500);
});

// six seeds side by side, to pick a favourite: a click on one draws it full size
$('sheet').addEventListener('click', () => {
  stop();
  stopSound();
  const m = current();
  if (m.game || m.tour || m.text) return; // the game, the show and a named place have no seeds to compare
  const c = ctx();
  const first = seedOf(seedIn.value);
  lastLines = []; // Copy and Listen have no single picture while the sheet shows
  const tw = Math.max(16, Math.floor((c.W - 4) / 3)), th = Math.max(8, Math.floor((c.H - 4) / 2));
  const grid = document.createElement('div');
  grid.className = 'sheet';
  for (let i = 0; i < 6; i++) {
    const seed = first + i;
    const b = document.createElement('button');
    b.className = 'tile';
    b.title = `seed ${seed}`;
    const pre = document.createElement('pre');
    pre.innerHTML = paint(m.kind, m.still({ W: tw, H: th, seed }).slice(0, th).map((l) => l.slice(0, tw)));
    const cap = document.createElement('span');
    cap.textContent = `seed ${seed}`;
    b.append(pre, cap);
    b.addEventListener('click', () => {
      seedIn.value = String(seed);
      draw();
    });
    grid.appendChild(b);
  }
  screen.replaceChildren(grid);
  legendEl.textContent = 'Pick one to draw it full size.';
  $('elsewhere').hidden = true;
});

$('dice').addEventListener('click', () => {
  seedIn.value = String(Math.floor(Math.random() * 100000));
  draw();
});
playBtn.addEventListener('click', play);
$('today').addEventListener('click', () => {
  const { mode, seed } = dailyPick();
  modeSel.value = mode;
  seedIn.value = String(seed);
  markToday(mode, seed);
  draw();
});
$('listen').addEventListener('click', listen);
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => refit(), 200);
});
// a link followed inside the page (or the back button) changes only the hash: draw what it names
window.addEventListener('hashchange', () => {
  loadHash();
  draw();
});
loadHash();
draw();
