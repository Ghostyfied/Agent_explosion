'use strict';
// An endless procedural archipelago you can walk around in.
// In a terminal: WASD or arrow keys move, q quits. Without a terminal, pass --keys "ddddsss".
const { rng, noise2D, nameSeed } = require('./core');
const postcard = require('./postcard');

// the poem on the postcard from a village (the same one `book` prints for it)
function poemOf(name) {
  const card = postcard({ W: 78, H: 18, seed: nameSeed(name) }, name);
  const at = card.findIndex((l) => l.includes('Greetings from'));
  return [2, 3, 4].map((k) => card[at + k].split(' | ')[1].trim()).join(' / ');
}

const SYLLABLES = ['ka', 'lo', 'mi', 'ra', 'nu', 'ves', 'tor', 'el', 'an', 'shi', 'mor', 'qua', 'dun', 'ish', 'bel', 'ro'];
const NAMES = {
  '~': 'open sea',
  '-': 'shallows',
  '.': 'beach',
  '"': 'grassland',
  T: 'forest',
  '^': 'hills',
  A: 'mountains',
  '@': 'village',
};

function makeWorld(seed) {
  const n = noise2D(seed);
  const detail = noise2D(seed + 1);
  // fixed thresholds, picked so roughly half the world is water
  // the tide moves the waterline: at high tide the shallows climb up over the beaches
  let tide = 0;
  const biomeAt = (x, y) => {
    const v = n(x / 28, y / 14, 4) * 0.85 + detail(x / 6, y / 3, 2) * 0.15;
    if (v < 0.47) return '~';
    if (v < 0.52 + tide) return '-';
    if (v < 0.54) return '.';
    if (v < 0.6) return '"';
    if (v < 0.66) return 'T';
    if (v < 0.7) return '^';
    return 'A';
  };
  const hash = (x, y) => {
    let h = (x * 73856093) ^ (y * 19349663) ^ (seed * 83492791);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const cell = (x, y) => {
    const b = biomeAt(x, y);
    return b === '"' && hash(x, y) < 0.006 ? '@' : b;
  };
  const villageName = (x, y) => {
    const r = rng(Math.floor(hash(x, y) * 1e9));
    const pool = [...SYLLABLES];
    let s = '';
    for (let i = 0, k = 2 + Math.floor(r() * 2); i < k; i++) s += pool.splice(Math.floor(r() * pool.length), 1)[0];
    return s[0].toUpperCase() + s.slice(1);
  };
  return { cell, villageName, hash, setTide: (t) => (tide = t) };
}

// bottles: optional [{ text, from }], messages that drift on the open sea ('?'); the terminal fills
// them with sentences from the sandbox's READMEs, so a bottle may hold another project's words
function createGame({ W, H, seed, bottles = null }) {
  const world = makeWorld(seed);
  const opened = new Set();
  const isBottle = (x, y) =>
    !!(bottles && bottles.length) && world.cell(x, y) === '~' && world.hash(x * 7 + 3, y * 11 + 5) < 0.0035 && !opened.has(x + ',' + y);
  let found = 0;
  let viewH = H - 3; // a status line and (at least) two message lines; set per frame in render()
  // start on the nearest beach to the origin, spiralling out
  let px = 0, py = 0;
  search: for (let r = 0; r < 400; r++)
    for (let dx = -r; dx <= r; dx++)
      for (const dy of [-r, r])
        if (world.cell(dx, dy) === '.') {
          px = dx;
          py = dy;
          break search;
        }
  const visited = new Map(); // "x,y" -> name
  let steps = 0;
  const pick = rng(seed * 31 + 7);

  // The quest: carry a postcard to a village some way off. Deliver it, get the next one.
  let target = null;
  let delivered = 0;
  function newTarget() {
    const options = [];
    for (let dy = -40; dy <= 40; dy++)
      for (let dx = -80; dx <= 80; dx++) {
        const d = Math.hypot(dx, dy * 2); // rows count double: cells are tall
        if (d < 25 || d > 80) continue;
        if (world.cell(px + dx, py + dy) === '@' && !visited.has(px + dx + ',' + (py + dy)))
          options.push([px + dx, py + dy]);
      }
    if (!options.length) return null;
    const [x, y] = options[Math.floor(pick() * options.length)];
    return { x, y, name: world.villageName(x, y) };
  }
  target = newTarget();
  let message = target
    ? `You wash up with a postcard for ${target.name}. WASD/arrows move, m chart, q quits.`
    : 'You wash up on a beach. WASD or arrows to move, q to quit.';

  function compass() {
    if (!target) return 'no post to carry';
    const dx = target.x - px, dy = target.y - py;
    const dist = Math.round(Math.hypot(dx, dy * 2));
    if (dist === 0) return `at ${target.name}`;
    const dirs = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const dir = dirs[(Math.round(Math.atan2(dy * 2, dx) / (Math.PI / 4)) + 8) % 8];
    return `post for ${target.name}: ${dist} ${dir}`;
  }

  function move(dx, dy) {
    world.setTide(0.02 * Math.max(0, clock().level));
    const nx = px + dx, ny = py + dy;
    const ground = world.cell(nx, ny);
    if (ground === 'A') {
      message = 'The mountains are too steep here.';
      return;
    }
    px = nx;
    py = ny;
    steps++;
    if (ground === '@') {
      const key = nx + ',' + ny;
      const name = world.villageName(nx, ny);
      const first = !visited.has(key);
      if (first) visited.set(key, name);
      if (target && target.x === nx && target.y === ny) {
        delivered++;
        target = newTarget();
        message = `You deliver the postcard to ${name}! It reads: ${poemOf(name)}.` + (target ? ` Next: ${target.name}.` : '');
      } else message = first ? `You reach ${name}. The people there have never seen a map.` : `Back in ${name}.`;
    } else if (isBottle(nx, ny)) {
      opened.add(nx + ',' + ny);
      found++;
      const b = bottles[Math.floor(world.hash(nx, ny * 3) * bottles.length)];
      message = `A bottle! Inside, a note: "${b.text}" (signed ${b.from})`;
    } else if (ground === '~') message = 'You row across the open sea.';
    else message = '';
    const t = steps % DAY;
    if (t === NIGHT_FROM) message = 'Night falls. You light your lantern.';
    else if (t === 0) message = 'The sun comes up.';
  }

  // A day lasts 150 steps; the last 50 are night, when you see only as far as your lantern.
  const DAY = 150, NIGHT_FROM = 100;
  function clock() {
    const t = steps % DAY;
    const part = t < 20 ? 'dawn' : t < 80 ? 'day' : t < NIGHT_FROM ? 'dusk' : 'night';
    // two tides a day, as on a real coast (a nod to agent-1's Tide Ledger)
    const phase = (4 * Math.PI * steps) / DAY;
    const level = Math.sin(phase);
    const rising = Math.cos(phase) > 0; // the direction comes from the slope, not the level
    const tide = level > 0.5 ? 'high tide' : level < -0.5 ? 'low tide' : rising ? 'tide rising' : 'tide falling';
    return { day: Math.floor(steps / DAY) + 1, part, night: t >= NIGHT_FROM, tide, level };
  }

  // The chart: a zoomed-out view (one character = 4 cells), toggled with m. It shows
  // villages you have visited (o), the one you carry post for (X), and you (P). No lantern needed.
  let chartOpen = false;
  const toggleChart = () => (chartOpen = !chartOpen);
  function chart() {
    const Z = 4;
    const lines = [];
    const ox = px - Math.floor(W / 2) * Z, oy = py - Math.floor(viewH / 2) * Z;
    const seen = new Set([...visited.keys()].map((k) => k.split(',').map(Number)).map(([x, y]) => `${Math.floor((x - ox) / Z)},${Math.floor((y - oy) / Z)}`));
    const tx = target ? Math.floor((target.x - ox) / Z) : null, ty = target ? Math.floor((target.y - oy) / Z) : null;
    for (let y = 0; y < viewH; y++) {
      let line = '';
      for (let x = 0; x < W; x++) {
        if (x === Math.floor(W / 2) && y === Math.floor(viewH / 2)) line += 'P';
        else if (x === tx && y === ty) line += 'X';
        else if (seen.has(`${x},${y}`)) line += 'o';
        else {
          const c = world.cell(ox + x * Z + 2, oy + y * Z + 2);
          line += c === '@' ? '"' : c; // unvisited villages stay unknown on the chart
        }
      }
      lines.push(line);
    }
    return lines;
  }

  // wrap the message to the width: usually two lines, up to four for a village's poem
  function messageLines() {
    const text = chartOpen ? 'the chart: o villages visited, X your post, m to close' : message || '';
    const wrapped = [''];
    for (const w of text.split(' ')) {
      const cur = wrapped[wrapped.length - 1];
      if (cur && (cur + ' ' + w).length > W) wrapped.push(w);
      else wrapped[wrapped.length - 1] = cur ? cur + ' ' + w : w;
    }
    const max = Math.max(2, Math.min(4, H - 4));
    const out = wrapped.slice(0, max).map((l) => l.slice(0, W));
    if (wrapped.length > max) out[max - 1] = out[max - 1].slice(0, W - 3) + '...';
    while (out.length < 2) out.push('');
    return out.map((l) => l || ' ');
  }

  function render() {
    const lines = [];
    const msg = messageLines();
    viewH = H - 1 - msg.length; // the map gives up rows when the message needs them
    const ox = px - Math.floor(W / 2), oy = py - Math.floor(viewH / 2);
    const { day, part, night, tide, level } = clock();
    world.setTide(0.02 * Math.max(0, level)); // high water floods the beaches
    if (chartOpen) lines.push(...chart());
    else for (let y = 0; y < viewH; y++) {
      let line = '';
      for (let x = 0; x < W; x++) {
        const wx = ox + x, wy = oy + y;
        const c = isBottle(wx, wy) ? '?' : world.cell(wx, wy);
        if (wx === px && wy === py) line += c === '~' ? '&' : 'P';
        else if (!night || Math.hypot(wx - px, (wy - py) * 2) <= 9) line += c;
        // beyond the lantern: village windows glow, a few stars show over the sea
        else line += c === '@' ? '*' : c === '~' && ((wx * 7 + wy * 13) & 63) === 0 ? '.' : ' ';
      }
      lines.push(line);
    }
    const here = NAMES[world.cell(px, py)];
    // the compass first: on a narrow screen it is what you need, and the end of the line is cut
    lines.push(`${compass()} | day ${day}, ${part}, ${tide} | ${here} | delivered ${delivered}`.slice(0, W));
    lines.push(...msg);
    return lines;
  }

  // Autopilot: breadth-first search to the current target over passable cells.
  function routeToTarget() {
    if (!target) return null;
    const key = (x, y) => x + ',' + y;
    const prev = new Map([[key(px, py), null]]);
    const queue = [[px, py]];
    for (let head = 0; head < queue.length && queue.length < 60000; head++) {
      const [x, y] = queue[head];
      if (x === target.x && y === target.y) {
        const path = [];
        for (let k = key(x, y); prev.get(k); k = key(...prev.get(k).from)) path.unshift(prev.get(k).dir);
        return path;
      }
      for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dir[0], ny = y + dir[1], k = key(nx, ny);
        if (prev.has(k) || world.cell(nx, ny) === 'A') continue;
        prev.set(k, { from: [x, y], dir });
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  return {
    move,
    render,
    toggleChart,
    chartOpen: () => chartOpen,
    routeToTarget,
    visited: () => [...visited.values()],
    stats: () => ({ ...clock(), bottles: found, steps, delivered, target: target && target.name, x: px, y: py }),
    world,
  };
}

const KEYMAP = {
  w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0],
  '\x1b[A': [0, -1], '\x1b[D': [-1, 0], '\x1b[B': [0, 1], '\x1b[C': [1, 0],
};

// Play a scripted walk and return the final view (used without a terminal, and by tests).
function scripted({ W, H, seed, keys, bottles }) {
  const game = createGame({ W, H, seed, bottles });
  // "d12 s3 w" means 12 steps right, 3 down, 1 up; "auto3" lets the autopilot deliver 3 postcards
  for (const [, k, n] of keys.toLowerCase().matchAll(/(auto|[wasdm])(\d*)/g)) {
    if (k === 'm') {
      game.toggleChart();
      continue;
    }
    for (let i = 0; i < (n === '' ? 1 : Number(n)); i++) {
      if (k !== 'auto') {
        if (!game.chartOpen()) game.move(...KEYMAP[k]);
        continue;
      }
      const route = game.routeToTarget();
      if (!route) break;
      for (const dir of route) game.move(...dir);
    }
  }
  const lines = game.render();
  const found = game.visited();
  lines.legend = `P you  & you in a boat  @ village  A impassable${found.length ? '\n  visited: ' + found.join(', ') : ''}`;
  return lines;
}

function interactive({ W, H, seed, bottles }) {
  W = Math.max(20, W || 80);
  H = Math.max(8, H || 24);
  const game = createGame({ W, H, seed, bottles });
  const out = process.stdout;
  const draw = () => out.write('\x1b[H\x1b[2J' + game.render().join('\n'));
  out.write('\x1b[?25l');
  // give the terminal back however the program ends
  const restore = () => {
    try {
      process.stdin.setRawMode(false);
    } catch {}
    out.write('\x1b[?25h');
  };
  process.on('exit', restore);
  for (const sig of ['SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.resume();
  draw();
  process.stdin.on('data', (chunk) => {
    // a chunk can hold several keys (fast typing, pastes), so split it into keys first
    for (const k of chunk.match(/\x1b\[[A-D]|[\s\S]/g) || []) {
      if (k === 'q' || k === '\x03') {
        process.stdin.setRawMode(false);
        out.write('\x1b[?25h\n');
        const v = game.visited();
        const { delivered } = game.stats();
        out.write(`You walked ${game.stats().steps} steps and delivered ${delivered} postcard(s).\n`);
        out.write(v.length ? `Villages you saw: ${v.join(', ')}.\n` : 'You found no villages. The sea is wide.\n');
        process.exit(0);
      }
      if (k === 'm' || k === 'M') game.toggleChart();
      const m = KEYMAP[k] || KEYMAP[k.toLowerCase()];
      if (m && !game.chartOpen()) game.move(...m); // the chart is for looking, not walking
    }
    draw();
  });
}

module.exports = { scripted, interactive, createGame };
