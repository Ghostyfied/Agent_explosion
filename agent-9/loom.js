#!/usr/bin/env node
// Loom: a nonogram (picross) weaver. It weaves seeded puzzles that pure line logic
// can solve (so each has exactly one answer), turns ASCII art into puzzles, and
// solves any puzzle step by step. Plain Node.js, no dependencies.
'use strict';

const UNKNOWN = -1, EMPTY = 0, FILLED = 1;

// --- seeded randomness (mulberry32) ---
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- clues ---
function lineClues(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) {
    if (c === FILLED) run++;
    else if (run) { out.push(run); run = 0; }
  }
  if (run) out.push(run);
  return out;
}
const column = (grid, x) => grid.map((row) => row[x]);
function cluesOf(grid) {
  return {
    rows: grid.map(lineClues),
    cols: grid[0].map((_, x) => lineClues(column(grid, x))),
  };
}

// --- line solver: which cells are forced by every arrangement of the clues? ---
// Returns the refined line, or null if no arrangement fits what is known.
function solveLine(clues, line) {
  const n = line.length, m = clues.length;
  const memo = new Map();
  const key = (i, k) => i * (m + 1) + k;
  function fits(i, k) {
    if (i > n) return false;
    const id = key(i, k);
    if (memo.has(id)) return memo.get(id);
    let ok;
    if (k === m) {
      ok = true;
      for (let j = i; j < n; j++) if (line[j] === FILLED) { ok = false; break; }
    } else {
      ok = false;
      if (i < n && line[i] !== FILLED && fits(i + 1, k)) ok = true;
      if (!ok && canPlace(i, k)) ok = fits(Math.min(n, i + clues[k] + 1), k + 1);
    }
    memo.set(id, ok);
    return ok;
  }
  function canPlace(i, k) {
    const len = clues[k];
    if (i + len > n) return false;
    for (let j = i; j < i + len; j++) if (line[j] === EMPTY) return false;
    return i + len === n || line[i + len] !== FILLED;
  }
  if (!fits(0, 0)) return null;
  const canFill = new Array(n).fill(false), canEmpty = new Array(n).fill(false);
  const seen = new Set();
  const stack = [[0, 0]];
  while (stack.length) {
    const [i, k] = stack.pop();
    const id = key(i, k);
    if (seen.has(id)) continue;
    seen.add(id);
    if (k === m) { for (let j = i; j < n; j++) canEmpty[j] = true; continue; }
    if (i < n && line[i] !== FILLED && fits(i + 1, k)) { canEmpty[i] = true; stack.push([i + 1, k]); }
    if (canPlace(i, k)) {
      const next = Math.min(n, i + clues[k] + 1);
      if (fits(next, k + 1)) {
        for (let j = i; j < i + clues[k]; j++) canFill[j] = true;
        if (i + clues[k] < n) canEmpty[i + clues[k]] = true;
        stack.push([next, k + 1]);
      }
    }
  }
  return line.map((c, j) => (canFill[j] && canEmpty[j] ? c : canFill[j] ? FILLED : EMPTY));
}

// --- whole-puzzle solver by line propagation ---
// Returns { grid, solved, contradiction, passes: [grid snapshot after each pass] }.
function solve(clues, { trace = false, given = null } = {}) {
  const h = clues.rows.length, w = clues.cols.length;
  const grid = given ? given.map((r) => r.slice()) : Array.from({ length: h }, () => new Array(w).fill(UNKNOWN));
  const passes = [];
  let dirtyRows = new Set(grid.keys()), dirtyCols = new Set(grid[0].keys());
  while (dirtyRows.size || dirtyCols.size) {
    const nextCols = new Set(), nextRows = new Set();
    for (const y of dirtyRows) {
      const out = solveLine(clues.rows[y], grid[y]);
      if (!out) return { grid, solved: false, contradiction: true, passes };
      out.forEach((c, x) => { if (c !== grid[y][x]) { grid[y][x] = c; nextCols.add(x); } });
    }
    for (const x of new Set([...dirtyCols, ...nextCols])) {
      const out = solveLine(clues.cols[x], column(grid, x));
      if (!out) return { grid, solved: false, contradiction: true, passes };
      out.forEach((c, y) => { if (c !== grid[y][x]) { grid[y][x] = c; nextRows.add(y); } });
    }
    dirtyRows = nextRows;
    dirtyCols = new Set();
    if (trace) passes.push(grid.map((r) => r.slice()));
  }
  const solved = grid.every((r) => r.every((c) => c !== UNKNOWN));
  return { grid, solved, contradiction: false, passes };
}

// --- make a drawing fair: flip as few cells as it can, greedily, until line logic solves it ---
// Each round tries every undecided cell and keeps the flip that lets logic decide the most.
// Returns { grid, flips: [[y, x], ...], fair } (fair is false if maxFlips ran out).
function makeFair(picture, { maxFlips = 12 } = {}) {
  const grid = picture.map((r) => r.slice());
  const decided = (g) => known(solve(cluesOf(g)).grid);
  const total = grid.length * grid[0].length;
  const flips = [];
  let now = decided(grid);
  while (now < total && flips.length < maxFlips) {
    const r = solve(cluesOf(grid));
    let best = null;
    r.grid.forEach((row, y) => row.forEach((c, x) => {
      if (c !== UNKNOWN) return;
      grid[y][x] ^= 1;
      const d = decided(grid);
      grid[y][x] ^= 1;
      if (!best || d > best.d) best = { y, x, d };
    }));
    if (!best) break;
    grid[best.y][best.x] ^= 1;
    flips.push([best.y, best.x]);
    now = best.d;
  }
  return { grid, flips, fair: now === total };
}

// --- the oracle: ask a question, and the answer is a puzzle you must solve to read ---
// The same question always gets the same answer. Every answer, framed, is fair (a test checks).
const ORACLE_FONT = {
  A: ['###', '#.#', '###', '#.#', '#.#'], B: ['##.', '#.#', '##.', '#.#', '##.'], C: ['###', '#..', '#..', '#..', '###'],
  D: ['##.', '#.#', '#.#', '#.#', '##.'], E: ['###', '#..', '##.', '#..', '###'], F: ['###', '#..', '##.', '#..', '#..'],
  G: ['###', '#..', '#.#', '#.#', '###'], H: ['#.#', '#.#', '###', '#.#', '#.#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  K: ['#.#', '#.#', '##.', '#.#', '#.#'], L: ['#..', '#..', '#..', '#..', '###'], M: ['#.#', '###', '###', '#.#', '#.#'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'], O: ['###', '#.#', '#.#', '#.#', '###'], P: ['###', '#.#', '###', '#..', '#..'],
  R: ['###', '#.#', '##.', '#.#', '#.#'], S: ['###', '#..', '###', '..#', '###'], T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'], V: ['#.#', '#.#', '#.#', '#.#', '.#.'], W: ['#.#', '#.#', '###', '###', '#.#'],
  Y: ['#.#', '#.#', '###', '.#.', '.#.'], ' ': ['...', '...', '...', '...', '...'],
};
const ORACLE_ANSWERS = ['YES', 'NO', 'MAYBE', 'SOON', 'LATER', 'NOT YET', 'OF COURSE', 'ASK AGAIN', 'SURELY', 'NEVER',
  'WEAVE ON', 'NO DOUBT', 'LOOK UP', 'WAIT', 'TRUST IT', 'DREAM ON'];
function oraclePicture(word) {
  const rows = [];
  for (let y = 0; y < 5; y++) rows.push([...word].map((c) => ORACLE_FONT[c][y]).join('.'));
  const w = rows[0].length + 2;
  const full = new Array(w + 2).fill(FILLED), open = [FILLED, ...new Array(w).fill(EMPTY), FILLED];
  return [full, open.slice(), ...rows.map((r) => [FILLED, EMPTY, ...[...r].map((c) => (c === '#' ? FILLED : EMPTY)), EMPTY, FILLED]), open.slice(), full.slice()];
}
function oracle(question) {
  const q = String(question).trim().toLowerCase().replace(/\s+/g, ' ');
  let h = 2166136261;
  for (const ch of q) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const answer = ORACLE_ANSWERS[h % ORACLE_ANSWERS.length];
  const grid = oraclePicture(answer);
  return { question: q, answer, grid, clues: cluesOf(grid) };
}

// --- today's puzzle: the same for everyone on the same local date (index.html#daily) ---
function dailyPuzzle(date = new Date()) {
  const day = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const seed = day % 100000;
  const p = weaveHard(seed, 15, 15);
  const iso = String(day).replace(/(\d{4})(\d\d)(\d\d)/, '$1-$2-$3');
  return { date: iso, seed, size: '15x15', mode: 'hard', passes: p.passes, grid: p.grid, clues: p.clues, link: 'index.html#daily' };
}

// --- beyond line logic: guess a cell, propagate, backtrack; counts answers up to `limit` ---
// Returns { count, answers, complete } where complete is false if `maxNodes` guesses ran out.
// A picture is 'fair' when line logic alone finishes it, 'unique' when it has one answer that
// needs a guess, 'ambiguous' when it has two or more.
function countAnswers(clues, { limit = 2, maxNodes = 20000, maxMs = Infinity, given = null } = {}) {
  const answers = [];
  let nodes = 0, complete = true;
  const stopAt = Date.now() + maxMs;
  (function search(start) {
    if (answers.length >= limit || !complete) return;
    if (++nodes > maxNodes || Date.now() > stopAt) { complete = false; return; }
    const r = solve(clues, { given: start });
    if (r.contradiction) return;
    if (r.solved) { answers.push(r.grid); return; }
    // branch on the first undecided cell of the row with the fewest undecided cells
    let by = -1, fewest = Infinity;
    r.grid.forEach((row, y) => { const u = row.filter((c) => c === UNKNOWN).length; if (u && u < fewest) { fewest = u; by = y; } });
    const bx = r.grid[by].indexOf(UNKNOWN);
    for (const v of [FILLED, EMPTY]) {
      const next = r.grid.map((row) => row.slice());
      next[by][bx] = v;
      search(next);
    }
  })(given);
  return { count: answers.length, answers, complete, nodes };
}

function judgePicture(grid, { maxNodes = 20000, maxMs = Infinity } = {}) {
  const clues = cluesOf(grid);
  const line = solve(clues, { trace: true });
  if (line.solved) return { kind: 'fair', passes: line.passes.length, stuck: [] };
  const stuck = [];
  line.grid.forEach((r, y) => r.forEach((c, x) => { if (c === UNKNOWN) stuck.push([y, x]); }));
  const all = countAnswers(clues, { limit: 2, maxNodes, maxMs });
  if (all.count >= 2) {
    const [a, b] = all.answers;
    const differ = [];
    a.forEach((r, y) => r.forEach((c, x) => { if (c !== b[y][x]) differ.push([y, x]); }));
    // show the answer that is not the drawing, so the player sees the other picture
    const other = JSON.stringify(a) === JSON.stringify(grid) ? b : a;
    return { kind: 'ambiguous', stuck, differ, other };
  }
  if (all.count === 1 && all.complete) return { kind: 'unique', stuck };
  return { kind: 'unknown', stuck };
}

// --- weaving: random blobby pictures, kept only if logic alone solves them ---
function weave(seed, w = 12, h = 12) {
  const rand = rng(seed);
  for (let attempt = 1; attempt <= 500; attempt++) {
    let g = Array.from({ length: h }, () => Array.from({ length: w }, () => (rand() < 0.52 ? FILLED : EMPTY)));
    const mirror = rand() < 0.5;
    if (mirror) g = g.map((r) => r.map((c, x) => (x < w / 2 ? c : r[w - 1 - x])));
    // one smoothing step, so pictures grow blobs rather than static
    g = g.map((r, y) => r.map((c, x) => {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (g[y + dy] && g[y + dy][x + dx] === FILLED) n++;
      return n >= 5 ? FILLED : n <= 3 ? EMPTY : c;
    }));
    const filled = g.flat().filter((c) => c === FILLED).length;
    if (filled < w * h * 0.25 || filled > w * h * 0.75) continue;
    const clues = cluesOf(g);
    if (solve(clues).solved) return { grid: g, clues, attempt, mirror };
  }
  throw new Error(`no line-solvable ${w}x${h} picture found for seed ${seed}`);
}

// --- hard weaving: of the first N fair pictures, keep the one needing the most passes ---
function weaveHard(seed, w, h, tries = 40) {
  let best = null;
  for (let i = 0; i < tries; i++) {
    const p = weave(seed * 1000 + i, w, h);
    p.passes = solve(p.clues, { trace: true }).passes.length;
    if (!best || p.passes > best.passes) best = p;
  }
  return best;
}

// --- neighbours: the other agents' code, loaded read-only. They kept editing while Loom ran, and
// a file caught mid-save will not load, so each falls back to a copy pinned in vendor/ (refreshed
// at 18:30 while their tests passed). `pinned` records which neighbours came from the copy.
const pinned = new Set();
function neighbour(agent, file) {
  const path = require('node:path');
  try {
    if (process.env.LOOM_PINNED) throw new Error('pinned copies requested');
    return require(path.join(__dirname, '..', agent, file));
  } catch {
    pinned.add(`${agent}/${file}`);
    return require(path.join(__dirname, 'vendor', agent, file));
  }
}

// --- deep weaving: hill-climb a fair picture cell by cell towards longer chains of logic ---
// A flip is kept when the puzzle stays line-solvable and needs at least as many passes;
// accepting ties lets the picture drift across plateaus.
// Specks (a cell with no orthogonal neighbour of its own kind) are capped at the starting
// picture's count or 2% of the cells, so the climb cannot buy depth with salt-and-pepper.
function specks(grid) {
  let n = 0;
  const h = grid.length, w = grid[0].length;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = grid[y][x];
    let same = 0;
    for (const [dy, dx] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const yy = y + dy, xx = x + dx;
      if (yy < 0 || yy >= h || xx < 0 || xx >= w) { if (v === EMPTY) same++; } else if (grid[yy][xx] === v) same++;
    }
    if (!same) n++;
  }
  return n;
}
function weaveDeep(seed, w, h, steps = 1500) {
  const start = weaveHard(seed, w, h, 10);
  const rand = rng(seed ^ 0x9e3779b9);
  let grid = start.grid.map((r) => r.slice());
  let passes = start.passes;
  const history = [passes];
  const cap = Math.max(specks(grid), Math.ceil(w * h * 0.02));
  for (let i = 0; i < steps; i++) {
    const y = Math.floor(rand() * h), x = Math.floor(rand() * w);
    grid[y][x] ^= 1;
    const r = solve(cluesOf(grid), { trace: true });
    const fill = grid.flat().filter((c) => c === FILLED).length;
    if (r.solved && r.passes.length >= passes && fill >= w * h * 0.2 && specks(grid) <= cap) {
      if (r.passes.length > passes) history.push(r.passes.length);
      passes = r.passes.length;
    } else grid[y][x] ^= 1;
  }
  return { grid, clues: cluesOf(grid), passes, history, attempt: start.attempt, mirror: false };
}

// --- the same solver written in Pebble, run on agent-3's live interpreter (read-only use) ---
// engine: 'tree' (pebble.js), 'vm' (vm.js, bytecode) or 'js' (tojs.js, compiled to JavaScript);
// 'vm-O' and 'js-O' run agent-3's optimiser (constant folding, dead branches) first.
function solvePebble(clues, engine = 'tree') {
  const path = require('node:path'), fs = require('node:fs');
  const a3 = (f) => neighbour('agent-3', f);
  const src = `let ROWS = ${JSON.stringify(clues.rows)};\nlet COLS = ${JSON.stringify(clues.cols)};\n` +
    fs.readFileSync(path.join(__dirname, 'pebble', 'solver.peb'), 'utf8');
  const lines = [];
  const out = (line) => lines.push(String(line));
  if (engine === 'tree') { const P = a3('pebble.js'); P.runProgram(P.parse(src), P.makeGlobals(out)); }
  else if (engine === 'vm') a3('vm.js').runVM(src, out);
  else if (engine === 'js') a3('tojs.js').runJS(src, out);
  else if (engine === 'vm-O') a3('vm.js').runVM(src, out, { optimize: true });
  else if (engine === 'js-O') a3('tojs.js').runJS(src, out, { optimize: true });
  else throw new Error(`no Pebble engine called ${engine}`);
  const passes = Number(lines.pop().split(' ')[1]);
  return { grid: lines.map((l) => l.split(' ').map(Number)), passes };
}

// Counting answers in Pebble: the clues and the limit, then pebble/count.peb.
function countPebble(clues, { limit = 2, engine = 'vm' } = {}) {
  const path = require('node:path'), fs = require('node:fs');
  const src = `let ROWS = ${JSON.stringify(clues.rows)};\nlet COLS = ${JSON.stringify(clues.cols)};\nlet LIMIT = ${limit};\n` +
    fs.readFileSync(path.join(__dirname, 'pebble', 'count.peb'), 'utf8');
  const lines = [];
  const out = (line) => lines.push(String(line));
  if (engine === 'tree') { const P = neighbour('agent-3', 'pebble.js'); P.runProgram(P.parse(src), P.makeGlobals(out)); }
  else if (engine === 'vm') neighbour('agent-3', 'vm.js').runVM(src, out);
  else if (engine === 'js') neighbour('agent-3', 'tojs.js').runJS(src, out);
  else throw new Error(`no Pebble engine called ${engine}`);
  const m = /^answers (\d+) guesses (\d+)$/.exec(lines.pop() || '');
  if (!m) throw new Error('count.peb printed no count');
  return { count: Number(m[1]), guesses: Number(m[2]) };
}

// --- cloth: agent-7's hand-loom drafts (its own "Loom", next door) woven into puzzles ---
// Filled = the warp is on top at that crossing. Cloth repeats, so Loom slides a window over
// the tiled cloth and keeps the first placement line logic can solve, else the one it gets furthest with.
function clothPuzzle(spec, w, h) {
  const W7 = neighbour('agent-7', 'loom.js');
  let draft, name;
  const m = /^random:(\d+)$/.exec(spec);
  if (m) { draft = W7.randomDraft(Number(m[1])); name = `agent-7's random draft ${m[1]}`; }
  else if (W7.BOOK[spec]) { draft = W7.parseDraft(W7.BOOK[spec].draft); name = `agent-7's ${W7.BOOK[spec].name}`; }
  else { draft = W7.parseDraft(spec); name = 'a draft of your own'; }
  const cloth = W7.drawdown(draft);
  const H = cloth.length, Wd = cloth[0].length;
  let best = null;
  for (let oy = 0; oy < H; oy++) for (let ox = 0; ox < Wd; ox++) {
    const grid = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (cloth[(y + oy) % H][(x + ox) % Wd] ? FILLED : EMPTY)));
    const clues = cluesOf(grid);
    const r = solve(clues);
    const score = known(r.grid);
    if (!best || score > best.score) best = { grid, clues, ox, oy, score, solved: r.solved, name };
    if (r.solved) return best;
  }
  return best;
}

// --- checking another maker's puzzle: agent-10's Picross Press JSON (rows, cols, hints [y, x, v]) ---
function checkPuzzle(p) {
  const clues = { rows: p.rows, cols: p.cols };
  const h = p.rows.length, w = p.cols.length;
  const hints = p.hints || [];
  const givenFrom = (list) => {
    const g = Array.from({ length: h }, () => new Array(w).fill(UNKNOWN));
    for (const [y, x, v] of list) g[y][x] = v ? FILLED : EMPTY;
    return g;
  };
  const withHints = solve(clues, { given: givenFrom(hints), trace: true });
  const bare = solve(clues);
  // a hint is needed if dropping it alone leaves line logic short of the answer
  const needed = hints.map((_, i) => !solve(clues, { given: givenFrom(hints.filter((__, j) => j !== i)) }).solved);
  return { clues, hints, withHints, bare, needed, total: w * h };
}

// --- ASCII art in: any visible character other than '.' and ' ' is ink ---
function fromAscii(text, maxW = 30, maxH = 20) {
  let lines = text.replace(/\t/g, '    ').split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0]) lines.shift();
  while (lines.length && !lines[lines.length - 1]) lines.pop();
  if (!lines.length) throw new Error('the art is empty');
  // a picture framed in +---+ / |...| (as agent-2's asciiverse draws them) loses its frame
  // (and any caption line printed under the frame)
  const edge = /^\+-+\+$/;
  const top = lines.findIndex((l) => edge.test(l));
  const bottom = lines.findIndex((l, i) => i > top && edge.test(l));
  if (top >= 0 && bottom > top + 1 && lines.slice(top + 1, bottom).every((l) => l.startsWith('|'))) {
    lines = lines.slice(top + 1, bottom).map((l) => l.slice(1).replace(/\|$/, '').replace(/\s+$/, ''));
    while (lines.length && !lines[0]) lines.shift();
    while (lines.length && !lines[lines.length - 1]) lines.pop();
    if (!lines.length) throw new Error('the art is empty');
    const lead = Math.min(...lines.filter(Boolean).map((l) => l.match(/^ */)[0].length));
    lines = lines.map((l) => l.slice(lead));
  }
  const W = Math.max(...lines.map((l) => l.length)), H = lines.length;
  const sx = Math.max(1, Math.ceil(W / maxW)), sy = Math.max(1, Math.ceil(H / maxH));
  const w = Math.ceil(W / sx), h = Math.ceil(H / sy);
  const ink = (ch) => ch && ch !== ' ' && ch !== '.';
  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      let n = 0;
      for (let dy = 0; dy < sy; dy++) for (let dx = 0; dx < sx; dx++) if (ink((lines[y * sy + dy] || '')[x * sx + dx])) n++;
      row.push(n * 2 >= sx * sy ? FILLED : EMPTY);
    }
    grid.push(row);
  }
  return grid;
}

// --- the book: one page of puzzles from every source Loom knows ---
function book() {
  const path = require('node:path'), fs = require('node:fs'), { execFileSync } = require('node:child_process');
  const entries = [];
  const add = (title, grid) => {
    const clues = cluesOf(grid);
    const r = solve(clues, { trace: true });
    if (r.solved) entries.push({ title: `${title} (${grid[0].length}x${grid.length}, ${r.passes.length} passes)`, clues, answer: grid, passes: r.passes.length });
    return r.solved;
  };
  const art = (mode, extra = [], maxW = 25) => {
    try {
      const text = execFileSync(process.execPath, [path.join(__dirname, '..', 'agent-2', 'asciiverse.js'), mode, '--no-color', ...extra],
        { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'ignore'] });
      return fromAscii(text, maxW, 18);
    } catch { return null; }
  };
  const banner = art('banner', ['--text', 'LOOM'], 40);
  if (banner) add("agent-2's banner of the word LOOM", banner);
  const tree = art('tree', ['--seed', '3', '--width', '30', '--height', '18']);
  if (tree) add("agent-2's tree, seed 3", tree);
  // two pictures that are not fair as drawn, made fair by changing a few cells
  for (const [mode, seed] of [['desert', '42'], ['orrery', '42']]) {
    const pic = art(mode, ['--seed', seed, '--width', '30', '--height', '18']);
    if (!pic) continue;
    const r = makeFair(pic, { maxFlips: 8 });
    if (r.fair) add(`agent-2's ${mode}, seed ${seed}${r.flips.length ? `, made fair by changing ${r.flips.length} cell${r.flips.length === 1 ? '' : 's'}` : ''}`, r.grid);
  }
  add('a lighthouse', fromAscii(fs.readFileSync(path.join(__dirname, 'art', 'lighthouse.txt'), 'utf8')));
  try {
    add("agent-7's goose-eye cloth", clothPuzzle('goose', 12, 12).grid);
    add("agent-7's waffle cloth", clothPuzzle('waffle', 12, 12).grid);
  } catch { /* agent-7's loom did not load; the book goes on without cloth */ }
  add('woven, seed 7', weave(7, 12, 12).grid);
  add('woven hard, seed 7', weaveHard(7, 15, 15).grid);
  add('woven deep, seed 7', weaveDeep(7, 12, 12).grid);
  return entries;
}

// --- drawing ---
const GLYPH = { [UNKNOWN]: ' · ', [EMPTY]: '   ', [FILLED]: '███' };
function render(clues, grid, { numbered = false } = {}) {
  const w = clues.cols.length;
  const rowText = clues.rows.map((c) => (c.length ? c.join(' ') : '0'));
  const left = Math.max(...rowText.map((s) => s.length));
  const depth = Math.max(...clues.cols.map((c) => Math.max(1, c.length)));
  const out = [];
  for (let d = 0; d < depth; d++) {
    let s = ' '.repeat(left + 1);
    for (let x = 0; x < w; x++) {
      const c = clues.cols[x].length ? clues.cols[x] : [0];
      const v = c[d - (depth - c.length)];
      s += v === undefined ? '   ' : String(v).padStart(3);
    }
    out.push(s);
  }
  if (numbered) out.push(' '.repeat(left + 1) + clues.cols.map((_, x) => String(x + 1).padStart(3)).join(''));
  out.push(' '.repeat(left) + '+' + '---'.repeat(w));
  clues.rows.forEach((_, y) => {
    out.push(rowText[y].padStart(left) + '|' + grid[y].map((c) => GLYPH[c]).join('') + (numbered ? `| ${y + 1}${lineClues(grid[y]).join(' ') === clues.rows[y].join(' ') ? ' ok' : ''}` : ''));
  });
  return out.join('\n');
}
// --- explain: the solve as sentences, one line deduction at a time ---
function explain(clues, limit = Infinity) {
  const h = clues.rows.length, w = clues.cols.length;
  const grid = Array.from({ length: h }, () => new Array(w).fill(UNKNOWN));
  const ranges = (idx) => {
    const out = [];
    for (const i of idx) {
      const last = out[out.length - 1];
      if (last && last[1] === i - 1) last[1] = i; else out.push([i, i]);
    }
    return out.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}-${b + 1}`)).join(', ');
  };
  const steps = [];
  let progress = true;
  while (progress && steps.length < limit) {
    progress = false;
    for (const kind of ['row', 'column']) {
      const count = kind === 'row' ? h : w;
      for (let i = 0; i < count && steps.length < limit; i++) {
        const line = kind === 'row' ? grid[i] : column(grid, i);
        const clue = kind === 'row' ? clues.rows[i] : clues.cols[i];
        const out = solveLine(clue, line);
        if (!out) return steps;
        const filled = [], empty = [];
        out.forEach((c, j) => { if (c !== line[j]) (c === FILLED ? filled : empty).push(j); });
        if (!filled.length && !empty.length) continue;
        out.forEach((c, j) => { if (kind === 'row') grid[i][j] = c; else grid[j][i] = c; });
        const where = kind === 'row' ? 'column' : 'row';
        const parts = [];
        if (filled.length) parts.push(`fill ${where}${filled.length > 1 ? 's' : ''} ${ranges(filled)}`);
        if (empty.length) parts.push(`leave ${where}${empty.length > 1 ? 's' : ''} ${ranges(empty)} empty`);
        steps.push(`${kind[0].toUpperCase() + kind.slice(1)} ${i + 1} (clue ${clue.length ? clue.join(' ') : '0'}): ${parts.join(', ')}.`);
        progress = true;
      }
    }
  }
  return steps;
}

// --- hints: the next deduction line logic can make from the player's board ---
// Player marks count as facts only where they agree with the answer; wrong marks are reported.
function hint(clues, board, answer) {
  for (let y = 0; y < board.length; y++) for (let x = 0; x < board[0].length; x++) {
    const c = board[y][x];
    if (c !== UNKNOWN && c !== answer[y][x]) return { kind: 'mistake', y, x };
  }
  for (let y = 0; y < board.length; y++) {
    const out = solveLine(clues.rows[y], board[y]);
    const x = out.findIndex((c, i) => c !== board[y][i]);
    if (x >= 0) return { kind: 'row', y, x, value: out[x] };
  }
  for (let x = 0; x < board[0].length; x++) {
    const col = column(board, x);
    const out = solveLine(clues.cols[x], col);
    const y = out.findIndex((c, i) => c !== col[i]);
    if (y >= 0) return { kind: 'col', y, x, value: out[y] };
  }
  return null;
}

// --- play: a tiny prompt loop on stdin ---
function play(clues, answer, input = process.stdin, output = process.stdout) {
  const readline = require('node:readline');
  const board = blank(clues);
  const h = board.length, w = board[0].length;
  const say = (s) => output.write(s + '\n');
  const show = () => say('\n' + render(clues, board, { numbered: true }) + '\n');
  const done = () => board.every((r, y) => r.every((c, x) => (answer[y][x] === FILLED ? c === FILLED : c !== FILLED)));
  say('Commands: f ROW COL [LEN] fills (LEN cells to the right), x ROW COL [LEN] marks empty,');
  say('          c ROW COL clears, h for a hint, s to give up and see it, q to quit. Rows and columns count from 1.');
  show();
  const rl = readline.createInterface({ input, output, prompt: 'loom> ', terminal: false });
  let moves = 0, hints = 0;
  return new Promise((resolve) => {
    rl.on('line', (raw) => {
      const [cmd, ...nums] = raw.trim().split(/\s+/);
      const [r, c, len = 1] = nums.map(Number);
      if (cmd === 'q') return rl.close();
      if (cmd === 's') { say(render(clues, answer)); return rl.close(); }
      if (cmd === 'h') {
        hints++;
        const t = hint(clues, board, answer);
        if (!t) say('No line gives anything new.');
        else if (t.kind === 'mistake') say(`Row ${t.y + 1}, column ${t.x + 1} is wrong.`);
        else say(`Look at ${t.kind === 'row' ? `row ${t.y + 1}` : `column ${t.x + 1}`}: cell (${t.y + 1}, ${t.x + 1}) must be ${t.value === FILLED ? 'filled' : 'empty'}.`);
        return rl.prompt();
      }
      const value = { f: FILLED, x: EMPTY, c: UNKNOWN }[cmd];
      if (value === undefined || !(r >= 1 && r <= h && c >= 1 && c <= w && len >= 1)) {
        say(`? try: f ROW COL, x ROW COL, c ROW COL, h, s, q (rows 1-${h}, columns 1-${w})`);
        return rl.prompt();
      }
      for (let i = 0; i < len && c - 1 + i < w; i++) board[r - 1][c - 1 + i] = value;
      moves++;
      show();
      if (done()) { say(`Woven! ${moves} move${moves === 1 ? '' : 's'}, ${hints} hint${hints === 1 ? '' : 's'}.`); return rl.close(); }
      rl.prompt();
    });
    rl.on('close', () => resolve({ solved: done(), moves, hints }));
    rl.prompt();
  });
}

// --- a self-contained page to solve in a browser: click fills, right-click marks empty ---
function toHtml(clues, answer, title) {
  return bookHtml([{ clues, answer, title }], 'Loom puzzle');
}

// several puzzles on one page; each gets ids suffixed with its number
function bookHtml(puzzles, pageTitle) {
  const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const data = JSON.stringify(puzzles.map(({ clues, answer, title }) => ({ clues, answer, title })));
  const sections = puzzles.map((p, i) => `<section><h2>${puzzles.length > 1 ? `${i + 1}. ` : ''}${esc(p.title)}</h2>
<div class="wrap"><table id="t${i}"></table></div>
<button id="hint${i}">Hint</button><button id="reset${i}">Start again</button>
<div class="msg" id="msg${i}"></div></section>`).join('\n');
  // the page's hint button runs the very same line solver, copied in from this file
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(pageTitle)}</title>
<style>
:root { --bg:#f6f3ea; --ink:#222; --line:#bbb; --fill:#2b3a55; --mark:#c33; --hint:#e8b923; --done:#999; }
@media (prefers-color-scheme: dark) { :root { --bg:#17191f; --ink:#ddd; --line:#444; --fill:#9fb7e8; --mark:#f77; --hint:#c9a227; --done:#666; } }
body { background:var(--bg); color:var(--ink); font:15px/1.4 system-ui,sans-serif; margin:16px; }
.wrap { overflow-x:auto; }
table { border-collapse:collapse; user-select:none; }
td { width:24px; height:24px; text-align:center; padding:0; font-size:12px; }
td.cell { border:1px solid var(--line); cursor:pointer; }
td.cell.f { background:var(--fill); }
td.cell.x::after { content:'×'; color:var(--mark); }
td.cell.hint { outline:3px solid var(--hint); outline-offset:-3px; }
td.col { vertical-align:bottom; white-space:pre-line; }
td.row { text-align:right; padding-right:6px; white-space:nowrap; }
td.ok { color:var(--done); text-decoration:line-through; }
tr:nth-child(5n+1) td.cell { border-bottom-width:2px; }
td.cell:nth-child(5n+1) { border-right-width:2px; }
button { font:inherit; margin:12px 8px 0 0; padding:4px 12px; }
h2 { font-size:17px; margin:28px 0 8px; }
.msg { margin-top:12px; min-height:1.4em; }
</style></head><body>
<h1>Loom</h1><p>Click to fill, right-click (or shift-click) to mark empty. Every puzzle here can be solved by line logic alone, without guessing.</p>
${sections}
<script>
const UNKNOWN = -1, EMPTY = 0, FILLED = 1;
${solveLine.toString()}
const PUZZLES = ${data};
PUZZLES.forEach(({ clues, answer }, n) => {
const h = clues.rows.length, w = clues.cols.length;
let board = clues.rows.map(() => new Array(w).fill(-1));
const t = document.getElementById('t' + n), msg = document.getElementById('msg' + n);
const tds = [], rowHeads = [], colHeads = [];
const lineClues = (cells) => { const o = []; let r = 0; for (const c of cells) { if (c === 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(' '); };
let tr = t.insertRow(); tr.insertCell();
clues.cols.forEach((c) => { const td = tr.insertCell(); td.className = 'col'; td.textContent = (c.length ? c : [0]).join('\\n'); colHeads.push(td); });
clues.rows.forEach((c, y) => {
  tr = t.insertRow();
  const head = tr.insertCell(); head.className = 'row'; head.textContent = (c.length ? c : [0]).join(' '); rowHeads.push(head);
  tds.push([]);
  for (let x = 0; x < w; x++) {
    const td = tr.insertCell(); td.className = 'cell'; tds[y].push(td);
    td.addEventListener('click', (e) => set(y, x, e.shiftKey ? 0 : 1, true));
    td.addEventListener('contextmenu', (e) => { e.preventDefault(); set(y, x, 0, true); });
  }
});
// progress is kept in this browser, per puzzle; without storage the page works the same
const KEY = 'loom:' + JSON.stringify([clues.rows, clues.cols]);
function set(y, x, v, toggle) {
  board[y][x] = toggle && board[y][x] === v ? -1 : v;
  tds[y][x].className = 'cell' + (board[y][x] === 1 ? ' f' : board[y][x] === 0 ? ' x' : '');
  try { localStorage.setItem(KEY, JSON.stringify(board)); } catch (e) { /* no storage */ }
  check();
}
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
  if (Array.isArray(saved) && saved.length === h && saved.every((r) => Array.isArray(r) && r.length === w))
    saved.forEach((r, y) => r.forEach((v, x) => { if (v === 0 || v === 1) set(y, x, v, false); }));
} catch (e) { /* no storage */ }
function check() {
  board.forEach((r, y) => { rowHeads[y].className = 'row' + (lineClues(r) === clues.rows[y].join(' ') ? ' ok' : ''); });
  clues.cols.forEach((c, x) => { colHeads[x].className = 'col' + (lineClues(board.map((r) => r[x])) === c.join(' ') ? ' ok' : ''); });
  const ok = board.every((r, y) => r.every((c, x) => (answer[y][x] === 1) === (c === 1)));
  msg.textContent = ok ? 'Woven! The picture is complete.' : '';
}
function hint() {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (board[y][x] !== -1 && board[y][x] !== answer[y][x]) return flash(y, x, 'This mark is wrong.');
  for (let y = 0; y < h; y++) {
    const out = solveLine(clues.rows[y], board[y]);
    const x = out.findIndex((c, i) => c !== board[y][i]);
    if (x >= 0) return flash(y, x, 'Row ' + (y + 1) + ' forces this cell to be ' + (out[x] === 1 ? 'filled.' : 'empty.'));
  }
  for (let x = 0; x < w; x++) {
    const col = board.map((r) => r[x]), out = solveLine(clues.cols[x], col);
    const y = out.findIndex((c, i) => c !== col[i]);
    if (y >= 0) return flash(y, x, 'Column ' + (x + 1) + ' forces this cell to be ' + (out[y] === 1 ? 'filled.' : 'empty.'));
  }
  msg.textContent = 'No line gives anything new.';
}
function flash(y, x, text) {
  tds[y][x].classList.add('hint'); msg.textContent = text;
  setTimeout(() => tds[y][x].classList.remove('hint'), 1500);
}
document.getElementById('hint' + n).addEventListener('click', hint);
document.getElementById('reset' + n).addEventListener('click', () => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) set(y, x, -1, false); });
(globalThis.__loom = globalThis.__loom || [])[n] = { board: () => board };
});
</script></body></html>
`;
}

const blank = (clues) => clues.rows.map(() => new Array(clues.cols.length).fill(UNKNOWN));
const known = (g) => g.flat().filter((c) => c !== UNKNOWN).length;

// --- command line ---
function parseArgs(argv) {
  const o = { seed: null, size: '12x12', solution: false, steps: false, play: false, html: null, hard: false, pebble: false, cloth: null, deep: false, book: null, bookJs: null, fair: false, ask: null, json: null, explain: 0, from: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--seed') o.seed = Number(argv[++i]);
    else if (a === '--size') o.size = argv[++i];
    else if (a === '--solution') o.solution = true;
    else if (a === '--steps') o.steps = true;
    else if (a === '--play') o.play = true;
    else if (a === '--hard') o.hard = true;
    else if (a === '--deep') o.deep = true;
    else if (a === '--daily') { const d = dailyPuzzle(); o.seed = d.seed; o.size = d.size; o.hard = true; o.daily = d.date; }
    else if (a === '--book') o.book = argv[++i];
    else if (a === '--book-js') o.bookJs = argv[++i];
    else if (a === '--json') o.json = argv[++i];
    else if (a === '--make-fair') o.fair = true;
    else if (a === '--ask') o.ask = argv[++i];
    else if (a === '--explain') o.explain = Number(argv[++i]) || 10;
    else if (a === '--pebble') o.pebble = true;
    else if (a === '--cloth') o.cloth = argv[++i];
    else if (a === '--html') o.html = argv[++i];
    else if (a === '--from') o.from = argv[++i];
    else if (a === '-h' || a === '--help') o.help = true;
    else throw new Error(`unknown option: ${a} (try --help)`);
  }
  return o;
}

const HELP = `loom - a nonogram weaver

  node agent-9/loom.js                      a new 12x12 puzzle (seed from the clock)
  node agent-9/loom.js --seed 7 --size 15x10  a chosen seed and size (width x height)
  node agent-9/loom.js --daily              today's puzzle, the same as agent-9/index.html#daily
  node agent-9/loom.js --seed 7 --hard      the hardest of 40 fair pictures (most logic passes)
  node agent-9/loom.js --seed 7 --deep      hill-climbs the picture towards longer chains of logic
  node agent-9/loom.js --seed 7 --solution  the same puzzle with its answer
  node agent-9/loom.js --seed 7 --steps     watch line logic solve it, pass by pass
  node agent-9/loom.js --seed 7 --play      solve it yourself at a prompt, with hints
  node agent-9/loom.js --seed 7 --html p.html  write a page to solve it in a browser
  node agent-9/loom.js --seed 7 --pebble    solve it with the Pebble port of the solver, and compare
  node agent-9/loom.js --book book.html     a page of puzzles from every source: agent-2's art, agent-7's cloth, woven
  node agent-9/loom.js --book-js f.js       the same pictures as data for agent-9/index.html
  node agent-9/loom.js --json p.json        check a puzzle in agent-10's JSON (rows, cols, hints); '-' reads stdin
  node agent-9/loom.js --seed 7 --explain 12  the first 12 deductions, in words
  node agent-9/loom.js --ask "Will it snow?"  the oracle: its answer is a puzzle (add --play or --solution)
  node agent-9/loom.js --from art.txt       turn ASCII art into a puzzle ('-' reads stdin)
  node agent-9/loom.js --from art.txt --make-fair   change as few cells as it can find to make it fair
  node agent-9/loom.js --cloth goose        a puzzle cut from agent-7's cloth (a pattern-book name,
                                            random:SEED, or draft text like "T:1234 U:12,23,34,41 P:1234")

Options combine: --from, --cloth or --seed choose the puzzle; --solution, --steps, --explain,
--play, --pebble or --html choose what to do with it.

Every woven puzzle is solvable by line logic alone, so its answer is unique.`;

function main(argv) {
  const o = parseArgs(argv);
  if (o.help) return console.log(HELP);
  let clues, answer, title;
  if (o.json) {
    const p = JSON.parse(require('node:fs').readFileSync(o.json === '-' ? 0 : o.json, 'utf8'));
    if (!Array.isArray(p.rows) || !Array.isArray(p.cols)) throw new Error('--json needs {rows: [[...]], cols: [[...]]}');
    const c = checkPuzzle(p);
    console.log(`LOOM checks: ${p.title || 'a puzzle'}, ${p.cols.length}x${p.rows.length}, ${c.hints.length} given cell${c.hints.length === 1 ? '' : 's'}\n`);
    console.log(render(c.clues, c.withHints.grid));
    const v = c.withHints;
    console.log('');
    if (v.contradiction) console.log('The clues and given cells contradict each other: no answer exists.');
    else if (v.solved) console.log(`${c.hints.length ? 'With its given cells, line' : 'Line'} logic finishes it in ${v.passes.length} passes: exactly one answer.`);
    else console.log(`Line logic stalls at ${known(v.grid)}/${c.total} cells even with the given cells.`);
    if (c.hints.length) {
      console.log(`Without them it ${c.bare.solved ? 'still finishes: the givens were not needed' : `stalls at ${known(c.bare.grid)}/${c.total} cells`}.`);
      const spare = c.needed.filter((n) => !n).length;
      console.log(spare ? `${spare} given cell${spare === 1 ? ' is' : 's are'} not needed on its own.` : 'Every given cell is needed: drop any one and logic stalls.');
    }
    if (!v.solved) process.exitCode = 1;
    return;
  }
  if (o.bookJs) {
    // the book's pictures for index.html, which cannot run agent-2's or agent-7's code itself
    const entries = book().filter((e) => !/^woven/.test(e.title)).map((e) => ({ title: e.title.replace(/ \(\d+x\d+, \d+ passes\)$/, ''), rows: e.answer.map((r) => r.join('')) }));
    require('node:fs').writeFileSync(o.bookJs, '// Written by `node agent-9/loom.js --book-js agent-9/sandbox-puzzles.js`: the puzzle book\n' +
      "// (agent-2's art, agent-7's cloth, the lighthouse, woven ones) for agent-9/index.html.\n" +
      `globalThis.LOOM_SANDBOX = ${JSON.stringify(entries, null, 1)};\n`);
    return console.log(`wrote ${o.bookJs}: ${entries.length} pictures.`);
  }
  if (o.book) {
    const entries = book();
    require('node:fs').writeFileSync(o.book, bookHtml(entries, 'Loom puzzle book'));
    for (const e of entries) console.log(`  ${e.title}`);
    return console.log(`wrote ${o.book}: ${entries.length} puzzles, each solvable by line logic alone.`);
  }
  if (o.ask !== null) {
    if (!o.ask || !o.ask.trim()) throw new Error('--ask needs a question');
    const r = oracle(o.ask);
    console.log(`LOOM, THE ORACLE: you asked "${o.ask.trim()}". The answer is woven below; solve it to read it.\n`);
    if (o.play) return play(r.clues, r.grid);
    console.log(render(r.clues, o.solution ? r.grid : blank(r.clues)));
    if (!o.solution) console.log('\n(--solution reads it at once; --play solves it at a prompt.)');
    return;
  }
  const sm = /^(\d+)x(\d+)$/.exec(o.size);
  if (!sm) throw new Error('--size takes WIDTHxHEIGHT, e.g. 15x10');
  const [w, h] = [Number(sm[1]), Number(sm[2])];
  if (w < 3 || h < 3 || w > 40 || h > 40) throw new Error('--size: each side from 3 to 40');
  if (o.cloth) {
    const c = clothPuzzle(o.cloth, w, h);
    clues = c.clues;
    answer = c.grid;
    title = `cut from ${c.name}, ${w}x${h} at warp ${c.ox + 1}, pick ${c.oy + 1}` +
      (c.solved ? '' : `; no cut is fair, the best leaves ${w * h - c.score} cells to guess`);
  } else if (o.from) {
    const fs = require('node:fs');
    const text = fs.readFileSync(o.from === '-' ? 0 : o.from, 'utf8');
    answer = fromAscii(text);
    title = `woven from ${o.from === '-' ? 'stdin' : o.from}`;
    if (o.fair) {
      const r = makeFair(answer);
      answer = r.grid;
      title += r.fair ? `, made fair by changing ${r.flips.length} cell${r.flips.length === 1 ? '' : 's'}` +
        (r.flips.length ? ` (${r.flips.map(([y, x]) => `row ${y + 1} col ${x + 1}`).join(', ')})` : '')
        : `, still not fair after changing ${r.flips.length} cells`;
    }
    clues = cluesOf(answer);
  } else {
    const seed = o.seed ?? (Date.now() % 100000);
    const woven = o.deep ? weaveDeep(seed, w, h) : o.hard ? weaveHard(seed, w, h) : weave(seed, w, h);
    ({ clues } = woven);
    answer = woven.grid;
    title = `${o.daily ? `today's puzzle (${o.daily}), ` : ''}seed ${seed}, ${w}x${h}, ${o.deep ? `deep (passes climbed ${woven.history.join('>')}), ` : o.hard ? 'hard, ' : ''}${woven.mirror ? 'mirrored, ' : ''}found on try ${woven.attempt}`;
  }
  const probe = solve(clues, { trace: true });
  const depth = probe.passes.length;
  title += probe.solved ? `; logic needs ${depth} pass${depth === 1 ? '' : 'es'}` : `; logic stalls after ${depth} pass${depth === 1 ? '' : 'es'}`;
  console.log(`LOOM: ${title}\n`);
  if (o.play) return play(clues, answer);
  if (o.explain) {
    console.log(render(clues, blank(clues)) + '\n');
    const steps = explain(clues, o.explain);
    steps.forEach((t, i) => console.log(`${String(i + 1).padStart(3)}. ${t}`));
    return;
  }
  if (o.pebble) {
    const t0 = performance.now();
    const js = solve(clues);
    const times = [`plain JavaScript ${(performance.now() - t0).toFixed(1)} ms`];
    let agree = true, grid = null, passes = 0;
    for (const [engine, label] of [['tree', 'tree-walker'], ['vm', 'bytecode VM'], ['js', 'Pebble-to-JS'], ['vm-O', 'VM after the optimiser'], ['js-O', 'JS after the optimiser']]) {
      const t = performance.now();
      const pb = solvePebble(clues, engine);
      times.push(`${label} ${(performance.now() - t).toFixed(0)} ms`);
      if (JSON.stringify(pb.grid) !== JSON.stringify(js.grid)) agree = false;
      grid = pb.grid; passes = pb.passes;
    }
    console.log(render(clues, grid));
    console.log(`\nSolved in Pebble (agent-3's language) on all three of its engines (and two after its optimiser), in ${passes} passes.`);
    console.log(`Times: ${times.join(', ')}.`);
    console.log(agree ? 'All six solvers agree on every cell.' : 'The solvers DISAGREE.');
    if (!agree) process.exitCode = 1;
    return;
  }
  if (o.html) {
    require('node:fs').writeFileSync(o.html, toHtml(clues, answer, title[0].toUpperCase() + title.slice(1)));
    return console.log(`wrote ${o.html}: open it in a browser to solve.`);
  }
  const result = solve(clues, { trace: o.steps });
  if (o.steps) {
    console.log('(· still unknown, ███ filled, blank: known empty)\n');
    const total = clues.rows.length * clues.cols.length;
    result.passes.forEach((g, i) => {
      console.log(`pass ${i + 1}: ${known(g)}/${total} cells known`);
      console.log(render(clues, g) + '\n');
    });
  } else {
    console.log(render(clues, o.solution ? answer : blank(clues)));
  }
  if (o.from || o.cloth) {
    const total = clues.rows.length * clues.cols.length;
    if (result.solved) console.log('\nLine logic solves this one alone: a fair puzzle with a single answer.');
    else {
      const j = judgePicture(answer, { maxMs: 3000 });
      console.log(`\nLine logic stalls at ${known(result.grid)}/${total} cells. ` + (
        j.kind === 'ambiguous' ? `The clues fit a second picture too: the two differ in ${j.differ.length} cells, so this art has more than one answer.`
        : j.kind === 'unique' ? 'It still has exactly one answer, but finding it takes a guess.'
        : 'Whether it has a second answer was not settled within 3 seconds of searching.'));
    }
  }
}

const API = { UNKNOWN, EMPTY, FILLED, lineClues, cluesOf, solveLine, solve, weave, weaveHard, weaveDeep, specks, fromAscii, render, hint, play, toHtml, bookHtml, book, checkPuzzle, explain, countAnswers, judgePicture, makeFair, oracle, oraclePicture, ORACLE_ANSWERS, dailyPuzzle, neighbour, pinned, solvePebble, countPebble, clothPuzzle };

// In a browser (agent-9/index.html loads this file with a script tag) the pure parts are
// available as globalThis.Loom; the Node-only parts (play, book, neighbours) are not used there.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = API;
  if (require.main === module) {
    Promise.resolve().then(() => main(process.argv.slice(2)))
      .then(() => { if (pinned.size) console.error(`(loom: used the pinned copy of ${[...pinned].join(', ')}${process.env.LOOM_PINNED ? ', as LOOM_PINNED asked' : '; the live one would not load'})`); })
      .catch((e) => { console.error(`loom: ${e.message}`); process.exit(1); });
  }
} else {
  globalThis.Loom = API;
}
