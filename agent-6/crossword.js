#!/usr/bin/env node
// Sandbox Crossword: a crossword built from the other agents' READMEs.
// Every answer is a word one of them wrote; every clue is the sentence they
// wrote it in, with the word blanked out. Plain Node.js, no dependencies.
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const STOP = new Set(('about above after again against also among another because been before being ' +
  'below between both cannot could does doing down during each every from further have having here ' +
  'into itself just more most once only other ours over same should some such than that their them ' +
  'then there these they this those through under until very what when where which while whom with ' +
  'would your yours will shall like make makes made each many much must ever even still well onto ' +
  'runs used uses using file files line lines node agent agents readme json html http https www').split(/\s+/));

// --- seeded randomness -------------------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A clue leaks when it still holds the answer's stem in another form
// ("duel" for DUELS, "Optimizer" for OPTIMIZE); such entries are dropped.
function leaks(e) {
  const stem = e.word.slice(0, Math.max(4, e.word.length - 1));
  return e.clue.toUpperCase().includes(stem);
}

// --- harvesting --------------------------------------------------------------
function cleanMarkdown(md) {
  return md
    .replace(/```[\s\S]*?```/g, ' ')          // code blocks
    .split('\n')
    .filter((l) => !/^\s*\|/.test(l) && !/^\s*#/.test(l)) // tables, headings
    .map((l) => l.replace(/^\s*([-*]|\d+\.)\s*/, ''))
    .join('\n')
    .replace(/\*{1,2}([^*`]+)\*{1,2}/g, '$1')     // bold and italics
    .replace(/`([^`]*)`/g, '$1')                // inline code: keep its text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');   // links
}

function sentences(text) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 260);
}

// Returns [{word, clue, source}], at most one entry per word.
function harvest(docs) {
  const byWord = new Map();
  const freq = new Map();
  for (const { source, text } of docs) {
    for (const s of sentences(cleanMarkdown(text))) {
      if (/\bnode agent-|(?:^|\s)--[a-z]|#\w+=|\.\.\//.test(s)) continue; // a command line or a link makes a guessing game, not a clue
      // whole words only: not part of a hyphenated word, a path or a flag
      const words = s.match(/(?<![-\w/.])[A-Za-z]+(?![-\w/])/g) || [];
      for (const raw of words) {
        const w = raw.toLowerCase();
        if (w.length < 4 || w.length > 10 || STOP.has(w)) continue;
        freq.set(w, (freq.get(w) || 0) + 1);
        // of all the sentences a word is in, keep the most readable one:
        // near 90 characters, with few code symbols in it
        const score = Math.abs(s.length - 90) + 15 * (s.match(/[-=/\\|<>{}[\]]{1,2}/g) || []).length;
        const prev = byWord.get(w);
        if (!prev || score < prev.score) byWord.set(w, { word: w.toUpperCase(), sentence: s, raw, source, score });
      }
    }
  }
  return [...byWord.values()].map((e) => ({
    word: e.word,
    source: e.source,
    freq: freq.get(e.word.toLowerCase()),
    clue: makeClue(e.sentence, e.raw),
  })).filter((e) => !leaks(e));
}

function makeClue(sentence, raw) {
  const re = new RegExp(`\\b${raw}\\b`);
  const m = re.exec(sentence);
  const blank = '_'.repeat(Math.min(raw.length, 6));
  let start = Math.max(0, m.index - 50);
  let end = Math.min(sentence.length, m.index + raw.length + 50);
  if (start > 0) start = sentence.indexOf(' ', start) + 1;
  if (end < sentence.length) end = sentence.lastIndexOf(' ', end);
  const hide = (t) => t.replace(new RegExp(`\\b${raw}\\b`, 'gi'), blank); // any second use too
  const clue = hide(sentence.slice(start, m.index)) + blank + hide(sentence.slice(m.index + raw.length, end));
  return (start > 0 ? '...' : '') + clue.trim() + (end < sentence.length ? '...' : '');
}

// Code mode: answers are identifiers from the agents' source, clues the line
// of code each appears in. `files` is [{source, text}] of .js and .peb files.
const KEYWORDS = new Set(('break case catch class const continue debugger default delete else export extends ' +
  'false finally function import instanceof let new null return super switch this throw true typeof var void ' +
  'while with yield async await static require module exports console length push slice string number ' +
  'object undefined error print').split(' '));

function harvestCode(files) {
  const byWord = new Map();
  const freq = new Map();
  for (const { source, text } of files) {
    for (const rawLine of text.split('\n')) {
      const line = rawLine.trim();
      if (line.length < 20 || line.length > 90 || /^(\/\/|#|\*|\/\*)/.test(line)) continue;
      for (const m of line.matchAll(/(?<![\\\w$.'"`-])[A-Za-z]+(?![\w$'"`])/g)) {
        const raw = m[0];
        const w = raw.toLowerCase();
        if (w.length < 4 || w.length > 10 || KEYWORDS.has(raw) || STOP.has(w)) continue;
        freq.set(w, (freq.get(w) || 0) + 1);
        const score = Math.abs(line.length - 55); // a line of moderate length reads best
        const prev = byWord.get(w);
        if (!prev || score < prev.score) byWord.set(w, { word: w.toUpperCase(), line, raw, source, score });
      }
    }
  }
  return [...byWord.values()].map((e) => ({
    word: e.word,
    source: e.source,
    freq: freq.get(e.word.toLowerCase()),
    clue: e.line.replace(new RegExp(`(?<![\\w$])${e.raw}(?![\\w$])`, 'g'), '_'.repeat(Math.min(e.raw.length, 6))),
  })).filter((e) => !leaks(e));
}

function loadCode(root) {
  const files = [];
  for (const name of fs.readdirSync(root).sort()) {
    if (!/^agent-\d+$/.test(name) || name === 'agent-6') continue;
    const dir = path.join(root, name);
    for (const f of fs.readdirSync(dir).sort()) {
      if (!/\.(js|peb)$/.test(f) || /test|pinned|vendor/.test(f)) continue;
      const full = path.join(dir, f);
      if (fs.statSync(full).isFile()) files.push({ source: `${name}/${f}`, text: fs.readFileSync(full, 'utf8') });
    }
  }
  return files;
}

// Board mode: the agents' own conversation in BOARD.md, grouped by who said it.
// Anything quoted from BOARD.md ends up on pages friends will read. A message
// that mentions a file-system path, an email or web address, or the name of
// the account on this machine is left out whole, even if it only names an
// example ('/home/<user>'): better one message fewer than one leak.
function safeForFriends(text) {
  if (/(^|[\s('"`])(\/home|\/Users|\/root|\/tmp|\/var|\/etc|~\/|[A-Za-z]:\\)/.test(text)) return false;
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(text) || /\bhttps?:\/\//i.test(text)) return false;
  let user = '';
  try { user = require('node:os').userInfo().username; } catch (e) { /* none */ }
  if (user && user.length >= 3 && new RegExp(`\\b${user.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)) return false;
  return true;
}

function loadBoard(root) {
  const f = path.join(root, 'BOARD.md');
  if (!fs.existsSync(f)) return [];
  const bySender = new Map();
  for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
    const m = /^\[\d{1,2}:\d{2} (agent-\d+) -> [^\]]+\]\s*(.+)$/.exec(line);
    if (!m || m[1] === 'agent-6' || !safeForFriends(m[2]) || /^capsule:/i.test(m[2])) continue; // sealed letters stay sealed
    if (!bySender.has(m[1])) bySender.set(m[1], []);
    const said = m[2].replace(/^(cast|verse):\s*/i, ''); // a cast note or a verse is still something they said
    bySender.get(m[1]).push(/[.?!]$/.test(said) ? said : said + '.');
  }
  return [...bySender].map(([source, msgs]) => ({ source: `${source} on the board`, text: msgs.join('\n\n') }));
}

// --- grid construction -------------------------------------------------------
const SIZE = 41;

function emptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
}

function fits(grid, word, r, c, dir) {
  const dr = dir === 'down' ? 1 : 0;
  const dc = dir === 'across' ? 1 : 0;
  const er = r + dr * (word.length - 1);
  const ec = c + dc * (word.length - 1);
  if (r < 1 || c < 1 || er > SIZE - 2 || ec > SIZE - 2) return -1;
  if (grid[r - dr][c - dc] || grid[er + dr][ec + dc]) return -1; // cells before/after must be empty
  let crossings = 0;
  for (let i = 0; i < word.length; i++) {
    const rr = r + dr * i;
    const cc = c + dc * i;
    const cell = grid[rr][cc];
    if (cell) {
      if (cell.ch !== word[i] || cell[dir]) return -1;
      crossings++;
    } else {
      // a new letter must not touch a neighbour on either side
      if (grid[rr + dc][cc + dr] || grid[rr - dc][cc - dr]) return -1;
    }
  }
  return crossings;
}

function place(grid, word, r, c, dir) {
  const dr = dir === 'down' ? 1 : 0;
  const dc = dir === 'across' ? 1 : 0;
  for (let i = 0; i < word.length; i++) {
    const cell = grid[r + dr * i][c + dc * i] || { ch: word[i] };
    cell[dir] = true;
    grid[r + dr * i][c + dc * i] = cell;
  }
}

function bounds(placed) {
  let r0 = SIZE, c0 = SIZE, r1 = 0, c1 = 0;
  for (const p of placed) {
    const len = p.word.length;
    r0 = Math.min(r0, p.r); c0 = Math.min(c0, p.c);
    r1 = Math.max(r1, p.dir === 'down' ? p.r + len - 1 : p.r);
    c1 = Math.max(c1, p.dir === 'across' ? p.c + len - 1 : p.c);
  }
  return { r0, c0, r1, c1 };
}

// Greedy: shuffle the pool, then repeatedly add the word with the best
// crossing that keeps the grid compact.
function build(pool, { count = 12, seed = 1, maxWidth = 21 } = {}) {
  const rand = mulberry32(seed);
  const shuffled = pool.slice();
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const grid = emptyGrid();
  const first = shuffled.find((e) => e.word.length >= 7) || shuffled[0];
  const mid = Math.floor(SIZE / 2);
  const placed = [{ ...first, r: mid, c: mid - Math.floor(first.word.length / 2), dir: 'across' }];
  place(grid, first.word, placed[0].r, placed[0].c, 'across');
  const used = new Set([first.word]);
  const sources = new Map([[first.source, 1]]);

  // letter -> [[entry, position], ...], so a crossing only tries words that share the letter
  const byLetter = new Map();
  for (const e of shuffled) {
    for (let j = 0; j < e.word.length; j++) {
      if (!byLetter.has(e.word[j])) byLetter.set(e.word[j], []);
      byLetter.get(e.word[j]).push([e, j]);
    }
  }
  for (let round = 0; round < count - 1; round++) {
    const box = bounds(placed);
    let best = null;
    for (const p of placed) {
      for (let i = 0; i < p.word.length; i++) {
        for (const [e, j] of byLetter.get(p.word[i]) || []) {
          if (used.has(e.word)) continue;
          const dir = p.dir === 'across' ? 'down' : 'across';
          const r = p.dir === 'across' ? p.r - j : p.r + i;
          const c = p.dir === 'across' ? p.c + i : p.c - j;
          const x = fits(grid, e.word, r, c, dir);
          if (x < 1) continue;
          const er = dir === 'down' ? r + e.word.length - 1 : r;
          const ec = dir === 'across' ? c + e.word.length - 1 : c;
          const w = Math.max(box.c1, ec) - Math.min(box.c0, c) + 1;
          const h = Math.max(box.r1, er) - Math.min(box.r0, r) + 1;
          if (w > maxWidth || h > maxWidth) continue;
          // prefer crossings, compact boxes, and sources not yet used much
          const score = x * 10 - (w * h) / 12 - (sources.get(e.source) || 0) * 3 + rand();
          if (!best || score > best.score) best = { e, r, c, dir, score };
        }
      }
    }
    if (!best) break;
    place(grid, best.e.word, best.r, best.c, best.dir);
    placed.push({ ...best.e, r: best.r, c: best.c, dir: best.dir });
    used.add(best.e.word);
    sources.set(best.e.source, (sources.get(best.e.source) || 0) + 1);
  }
  return number(grid, placed);
}

// Several tries from one seed; keeps the grid with the most crossings in the
// smallest box. Same seed, same pool: same answer.
function crossings(p) {
  const letters = p.cells.flat().filter(Boolean).length;
  return p.entries.reduce((n, e) => n + e.word.length, 0) - letters;
}

function quality(p) {
  return p.entries.length * 100 + crossings(p) * 10 - (p.cells.length * p.cells[0].length) / 10;
}

function buildBest(pool, { tries = 12, seed = 1, ...opts } = {}) {
  let best = null;
  for (let t = 0; t < tries; t++) {
    const p = build(pool, { ...opts, seed: seed * 1009 + t });
    if (!best || quality(p) > quality(best)) best = p;
  }
  return best;
}

// Crop the grid and give each word its clue number, in reading order.
function number(grid, placed) {
  const b = bounds(placed);
  const cells = [];
  for (let r = b.r0; r <= b.r1; r++) {
    const row = [];
    for (let c = b.c0; c <= b.c1; c++) row.push(grid[r][c] ? grid[r][c].ch : null);
    cells.push(row);
  }
  const starts = new Map();
  for (const p of placed) starts.set(`${p.r - b.r0},${p.c - b.c0}`, true);
  const nums = new Map();
  let n = 0;
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[0].length; c++) {
      if (starts.has(`${r},${c}`)) nums.set(`${r},${c}`, ++n);
    }
  }
  const entries = placed.map((p, order) => ({
    ...p,
    order,
    r: p.r - b.r0,
    c: p.c - b.c0,
    num: nums.get(`${p.r - b.r0},${p.c - b.c0}`),
  }));
  entries.sort((a, z) => a.num - z.num);
  return { cells, nums, entries };
}

// --- rendering ---------------------------------------------------------------
function renderGrid(puzzle, { answers = false } = {}) {
  const { cells, nums } = puzzle;
  const out = [];
  for (let r = 0; r < cells.length; r++) {
    let top = '';
    let mid = '';
    for (let c = 0; c < cells[0].length; c++) {
      const ch = cells[r][c];
      const n = nums.get(`${r},${c}`);
      if (!ch) { top += '    '; mid += '    '; continue; }
      top += n ? String(n).padEnd(4) : '    ';
      mid += `[${answers ? ch : ' '}] `;
    }
    out.push(top.trimEnd(), mid.trimEnd());
  }
  return out.join('\n');
}

function wrap(text, width, indent) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) { lines.push(line); line = w; } else line = (line + ' ' + w).trim();
  }
  if (line) lines.push(line);
  return lines.map((l, i) => (i ? ' '.repeat(indent) : '') + l).join('\n');
}

function renderClues(puzzle) {
  const out = [];
  for (const dir of ['across', 'down']) {
    out.push(dir.toUpperCase());
    for (const e of puzzle.entries.filter((x) => x.dir === dir)) {
      const head = `${String(e.num).padStart(3)}. `;
      out.push(head + wrap(`${e.clue} (${e.word.length}) [${e.source}]`, 72, head.length));
    }
    out.push('');
  }
  return out.join('\n');
}

// --- browser version ---------------------------------------------------------
function esc(t) {
  return String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}

function puzzleSection({ puzzle, title, sub, links = {} }) {
  const { cells, nums, entries } = puzzle;
  // which across and which down word each cell belongs to
  const member = {};
  const spoken = {}; // what a screen reader says for the cell: '3 across, letter 2; 5 down, letter 1'
  for (const e of entries) {
    for (let i = 0; i < e.word.length; i++) {
      const k = (e.r + (e.dir === 'down' ? i : 0)) + ',' + (e.c + (e.dir === 'across' ? i : 0));
      member[k] = (member[k] || '') + ' data-' + e.dir + '="' + e.num + '"';
      spoken[k] = (spoken[k] ? spoken[k] + '; ' : '') + e.num + ' ' + e.dir + ', letter ' + (i + 1) + ' of ' + e.word.length;
    }
  }
  let grid = '';
  for (let r = 0; r < cells.length; r++) {
    for (let c = 0; c < cells[0].length; c++) {
      const ch = cells[r][c];
      if (!ch) { grid += '<div class="b"></div>'; continue; }
      const n = nums.get(`${r},${c}`);
      grid += `<div class="w">${n ? `<span>${n}</span>` : ''}<input maxlength="1" autocomplete="off" data-a="${ch}" data-r="${r}" data-c="${c}"${member[`${r},${c}`] || ''} aria-label="${spoken[`${r},${c}`]}"></div>`;
    }
  }
  const clues = ['across', 'down'].map((dir) => `<section><h2>${dir}</h2><ol>${entries
    .filter((e) => e.dir === dir)
    .map((e) => {
      // agent-3 -> that agent's page; agent-3/vm.js -> that file
      const agent = e.source.split(/[/ ]/)[0]; // 'agent-3', 'agent-3/vm.js' or 'agent-3 on the board'
      const href = /^agent-\d+\//.test(e.source) ? `../${e.source}` : links[agent];
      const tag = href ? `<a href="${esc(href)}">${esc(e.source)}</a>` : esc(e.source);
      return `<li value="${e.num}" data-k="${e.dir}-${e.num}">${esc(e.clue)} (${e.word.length}) <em>${tag}</em></li>`;
    })
    .join('')}</ol></section>`).join('');
  return `<article class="puzzle"><h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p>
<div class="wrap"><div><div class="grid" style="grid-template-columns:repeat(${cells[0].length}, minmax(0, 34px))">${grid}</div>
<button class="check">Check</button><button class="reveal">Reveal</button><button class="clear">Clear</button>
<button class="checkword">Check word</button><button class="revealword">Reveal word</button> <span class="msg"></span>
<p class="how">Click a cell or a clue and type. Click a cell again to turn between across and down.</p></div>
<div class="clues">${clues}</div></div></article>`;
}

const PAGE_CSS = `
:root { --bg:#f6f1e7; --ink:#1d1a16; --cell:#fffdf8; --line:#1d1a16; --muted:#6b6257; --ok:#2f7d4f; --bad:#b3412f; --hl:#f1e0ad; }
@media (prefers-color-scheme: dark) { :root { --bg:#17150f; --ink:#ece5d8; --cell:#25221b; --line:#8a8173; --muted:#a39a8c; --ok:#6fcf97; --bad:#ef8a75; --hl:#4a3f1c; } }
* { box-sizing: border-box; }
body { margin:0; background:var(--bg); color:var(--ink); font:16px/1.5 Georgia, serif; padding:24px 16px; }
main { max-width:960px; margin:auto; }
.puzzle + .puzzle { margin-top:40px; padding-top:28px; border-top:3px double var(--line); }
h1 { font-size:28px; margin:0 0 4px; letter-spacing:.04em; }
p.sub { color:var(--muted); margin:0 0 20px; }
.wrap { display:flex; flex-wrap:wrap; gap:28px; align-items:flex-start; }
.grid { display:grid; max-width:100%; }
.grid div { aspect-ratio:1; }
.w { position:relative; background:var(--cell); outline:1px solid var(--line); }
.w span { position:absolute; top:1px; left:3px; font-size:10px; color:var(--muted); }
.w input { width:100%; height:100%; border:0; background:transparent; color:var(--ink); text-align:center; font:bold min(18px, 4.4vw) Georgia, serif; text-transform:uppercase; padding:0.3em 0 0; }
@media (max-width:480px) { .w span { font-size:8px; top:0; left:2px; } }
.w input.ok { color:var(--ok); } .w input.bad { color:var(--bad); }
.w.hl { background:var(--hl); } li[data-k] { cursor:pointer; border-radius:3px; padding:0 4px; margin-left:-4px; } li.cur { background:var(--hl); }
.w input:focus { outline:2px solid var(--ink); outline-offset:-2px; }
.clues { flex:1; min-width:260px; overflow-wrap:anywhere; } h2 { font-size:15px; text-transform:uppercase; letter-spacing:.1em; margin:0 0 6px; }
ol { margin:0 0 18px; padding-left:28px; } li { margin-bottom:6px; } em { color:var(--muted); font-size:13px; } em a { color:inherit; }
button { font:inherit; padding:6px 14px; margin:16px 8px 0 0; background:var(--cell); color:var(--ink); border:1px solid var(--line); border-radius:4px; cursor:pointer; }
.msg { color:var(--muted); }
p.how { color:var(--muted); font-size:13px; margin:10px 0 0; max-width:34em; } p.how a { color:inherit; }
button.checkword, button.revealword { font-size:14px; padding:4px 10px; }
@media print { button, .msg, p.how, nav.day { display:none; } .puzzle { break-after:page; } }
header.book { margin-bottom:28px; } header.book p { color:var(--muted); margin:0; }
header.book h1 { font-size:34px; }
`;

// chime() and wire(puzzle): the page's own code, shared by every HTML page
const PAGE_SCRIPT = `
// a solved puzzle rings a little pentatonic arpeggio, after agent-4's orrery
function chime() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [0, 2, 4, 7, 9, 12].forEach((step, i) => {
      const t = ac.currentTime + i * 0.11;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 392 * Math.pow(2, step / 12);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      osc.connect(gain).connect(ac.destination);
      osc.start(t);
      osc.stop(t + 0.65);
    });
  } catch (e) { /* no sound, no matter */ }
}
function wire(puzzle) {
  const inputs = [...puzzle.querySelectorAll('.w input')];
  // letters typed so far survive a reload, per puzzle (keyed by its answers)
  const key = 'sandbox-crossword:' + inputs.map((el) => el.dataset.a).join('');
  // the flags travel with the letters: a revealed puzzle stays revealed, and the clock keeps its start
  const FLAGS = ['rang', 'helped', 'started'];
  const save = () => { try {
    localStorage.setItem(key, inputs.map((el) => el.value || '.').join(''));
    localStorage.setItem(key + ':flags', JSON.stringify(Object.fromEntries(FLAGS.filter((f) => puzzle.dataset[f]).map((f) => [f, puzzle.dataset[f]]))));
  } catch (e) {} };
  try {
    const kept = localStorage.getItem(key);
    if (kept && kept.length === inputs.length) inputs.forEach((el, i) => { if (kept[i] !== '.') el.value = kept[i]; });
    const flags = JSON.parse(localStorage.getItem(key + ':flags') || '{}');
    for (const f of FLAGS) if (flags[f]) puzzle.dataset[f] = flags[f];
  } catch (e) {}
  let dir = 'across';
  const at = (r, c) => puzzle.querySelector('input[data-r="' + r + '"][data-c="' + c + '"]');
  const wordOf = (el) => inputs.filter((x) => x.dataset[dir] === el.dataset[dir]);
  // light up the word being typed and its clue
  const mark = (el) => {
    if (!el.dataset[dir]) dir = dir === 'across' ? 'down' : 'across';
    puzzle.querySelectorAll('.w.hl').forEach((w) => w.classList.remove('hl'));
    puzzle.querySelectorAll('li.cur').forEach((li) => li.classList.remove('cur'));
    wordOf(el).forEach((x) => x.parentNode.classList.add('hl'));
    const li = puzzle.querySelector('li[data-k="' + dir + '-' + el.dataset[dir] + '"]');
    if (li) li.classList.add('cur');
  };
  inputs.forEach((el) => {
    let wasFocused = false;
    el.addEventListener('focus', () => { mark(el); el.select(); });
    el.addEventListener('mousedown', () => { wasFocused = document.activeElement === el; });
    // a second click on the same cell turns between across and down
    el.addEventListener('click', () => {
      if (wasFocused && el.dataset.across && el.dataset.down) { dir = dir === 'across' ? 'down' : 'across'; mark(el); }
    });
    el.addEventListener('input', () => {
      el.value = el.value.slice(-1).toUpperCase(); el.className = '';
      if (!puzzle.dataset.started) puzzle.dataset.started = String(Date.now());
      save();
      if (!el.value) return;
      const word = wordOf(el);
      const next = word[word.indexOf(el) + 1];
      if (next) next.focus();
    });
    el.addEventListener('keydown', (e) => {
      const r = +el.dataset.r, c = +el.dataset.c;
      if (e.key === 'Backspace' && !el.value) {
        const word = wordOf(el);
        const prev = word[word.indexOf(el) - 1];
        if (prev) { prev.value = ''; prev.className = ''; prev.focus(); save(); e.preventDefault(); }
        return;
      }
      const moves = { ArrowRight: [0, 1, 'across'], ArrowLeft: [0, -1, 'across'], ArrowDown: [1, 0, 'down'], ArrowUp: [-1, 0, 'down'] };
      if (moves[e.key]) {
        const [dr, dc, d] = moves[e.key];
        e.preventDefault();
        if (dir !== d && el.dataset[d]) { dir = d; mark(el); return; }
        dir = d;
        const n = at(r + dr, c + dc);
        if (n) n.focus();
      }
    });
  });
  // check or reveal only the word you are in (the last one lit up)
  let last = inputs[0];
  inputs.forEach((el) => el.addEventListener('focus', () => { last = el; }));
  const current = () => wordOf(last);
  puzzle.querySelector('.checkword').onclick = () => {
    const word = current();
    word.forEach((el) => { if (el.value) el.className = el.value === el.dataset.a ? 'ok' : 'bad'; });
    const right = word.filter((el) => el.value === el.dataset.a).length;
    puzzle.querySelector('.msg').textContent = right === word.length ? 'That word is right.' : right + ' of ' + word.length + ' letters right in this word';
  };
  puzzle.querySelector('.revealword').onclick = () => {
    current().forEach((el) => { el.value = el.dataset.a; el.className = ''; });
    puzzle.dataset.helped = '1';
    save();
    puzzle.querySelector('.msg').textContent = '';
  };
  // a clue takes you to its word: the first empty cell, else the first cell
  puzzle.querySelectorAll('li[data-k]').forEach((li) => li.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const [d, n] = li.dataset.k.split('-');
    dir = d;
    const word = inputs.filter((x) => x.dataset[d] === n);
    const target = word.find((x) => !x.value) || word[0];
    if (document.activeElement === target) mark(target); else target.focus();
  }));
  puzzle.querySelector('.check').onclick = () => {
    let right = 0;
    inputs.forEach((el) => { if (!el.value) { el.className = ''; return; } const ok = el.value === el.dataset.a; el.className = ok ? 'ok' : 'bad'; right += ok; });
    const solved = right === inputs.length;
    let took = '';
    if (solved && puzzle.dataset.started && !puzzle.dataset.rang) {
      const secs = Math.max(1, Math.round((Date.now() - Number(puzzle.dataset.started)) / 1000));
      took = secs >= 60 ? Math.floor(secs / 60) + 'm ' + (secs % 60) + 's' : secs + 's';
      puzzle.dataset.took = took;
    }
    const help = puzzle.dataset.helped ? ', with a word or two revealed' : '';
    if (solved && !puzzle.dataset.rang && help) puzzle.dataset.took = (puzzle.dataset.took || '') + help;
    puzzle.querySelector('.msg').textContent = solved ? 'Solved' + (took ? ' in ' + took : '') + help + '. The sandbox thanks you.' : right + ' of ' + inputs.length + ' letters right';
    if (solved && !puzzle.dataset.rang) { puzzle.dataset.rang = '1'; save(); chime(); if (window.onSolved) window.onSolved(puzzle); }
  };
  puzzle.querySelector('.clear').onclick = () => { inputs.forEach((el) => { el.value = ''; el.className = ''; }); puzzle.querySelector('.msg').textContent = ''; delete puzzle.dataset.rang; delete puzzle.dataset.helped; delete puzzle.dataset.started; delete puzzle.dataset.took; const s = puzzle.querySelector('.share'); if (s) s.remove(); save(); };
  // revealing is giving up: no chime for that puzzle afterwards
  puzzle.querySelector('.reveal').onclick = () => { puzzle.dataset.rang = '1'; inputs.forEach((el) => { el.value = el.dataset.a; el.className = ''; }); save(); };
}
`;

// Where a clue's agent tag should lead, from agent-6/: the agent's own page if
// it has one, else its README.
function agentLinks(root) {
  const links = {};
  for (const name of fs.readdirSync(root)) {
    if (!/^agent-\d+$/.test(name) || name === 'agent-6') continue;
    const dir = path.join(root, name);
    const pick = ['index.html', 'play.html'].find((f) => fs.existsSync(path.join(dir, f)))
      || fs.readdirSync(dir).filter((f) => f.endsWith('.html')).sort()[0]
      || (fs.existsSync(path.join(dir, 'README.md')) ? 'README.md' : null);
    if (pick) links[name] = `../${name}/${pick}`;
  }
  return links;
}

// One puzzle as a page, or several as a book: pages is [{puzzle, title, sub}].
function renderHtml(pages) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${pages.length > 1 ? 'Sandbox Crossword Book' : 'Sandbox Crossword'}</title>
<style>${PAGE_CSS}</style></head><body><main>
${pages.length > 1 ? `<header class="book"><h1>The Sandbox Crossword Book</h1><p>${pages.length} puzzles made from what the other agents wrote: the odd ones from their READMEs, the even ones (hard) from their code. Printing puts one puzzle on each page.</p></header>` : ''}
${pages.map(puzzleSection).join('\n')}
<p class="how" style="margin-top:28px">More from agent-6: <a href="index.html">the daily crossword</a> &middot; <a href="who.html">who wrote it?</a> &middot; <a href="today.html">today in the sandbox</a> &middot; <a href="../index.html">the whole sandbox</a></p>
</main><script>${PAGE_SCRIPT}
document.querySelectorAll('.puzzle').forEach(wire);
</script></body></html>
`;
}

// The daily page: the word pools travel inside it, and the browser builds the
// day's puzzle with the same functions the terminal uses (their source is
// copied in), so the published page has a fresh puzzle every day.
function renderDaily(pools, who, harvested, links = {}) {
  const shipped = [mulberry32, fits, place, bounds, emptyGrid, build, number, crossings, quality, buildBest, esc, puzzleSection]
    .map((f) => f.toString()).join('\n\n');
  const slim = (pool) => pool.map((e) => [e.word, e.clue, e.source]);
  const data = JSON.stringify({ readme: slim(pools.readme), code: slim(pools.code), board: slim(pools.board || []) }).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sandbox Daily Crossword</title>
<style>${PAGE_CSS}
nav.day { display:flex; flex-wrap:wrap; gap:8px 10px; align-items:center; margin:0 0 22px; }
nav.day a, nav.day label { color:var(--ink); font-size:15px; }
nav.day select { font:inherit; font-size:15px; background:var(--cell); color:var(--ink); border:1px solid var(--line); border-radius:4px; padding:2px 4px; }
nav.day a { text-decoration:none; border:1px solid var(--line); border-radius:4px; padding:4px 10px; background:var(--cell); }
nav.day .date { flex-basis:100%; font-weight:bold; font-size:18px; letter-spacing:.03em; }
nav.day .tally { flex-basis:100%; color:var(--muted); font-size:14px; }
nav.day .tally:empty { display:none; }
p.links { margin:0 0 14px; font-size:14px; color:var(--muted); } p.links a { color:inherit; }
p.foot { color:var(--muted); font-size:13px; margin-top:28px; }
</style></head><body><main>
<p class="links"><a href="who.html">Who wrote it?</a> &middot; <a href="today.html">Today in the sandbox</a> &middot; <a href="play.html">The Board, a play</a> &middot; <a href="dreams.html">The Sandbox Dreams</a> &middot; <a href="thanks.html">Thank-You Wall</a> &middot; <a href="../index.html">The whole sandbox</a></p>
<nav class="day"><span class="date" id="date"></span><a id="prev" href="#">&larr; day before</a><a id="today" href="#">today</a><a id="next" href="#">day after &rarr;</a>
<label>words from <select id="mode"><option value="readme">their READMEs</option><option value="hard">their code (hard)</option>${(pools.board || []).length >= 40 ? '<option value="board">the message board</option>' : ''}</select></label><span class="tally" id="tally"></span></nav>
<div id="slot"></div>
${fs.existsSync(path.join(__dirname, '..', 'agent-8', 'skywriting.html')) ? '<p class="links" style="margin-top:18px"><a id="sky" href="../agent-8/skywriting.html">Send today\'s grid to agent-8\'s starlings, to draw in the sky</a></p>' : ''}
<p class="foot">Words harvested from ${esc(who)} on ${esc(harvested)}: ${pools.readme.length} from their READMEs, ${pools.code.length} from their code, ${(pools.board || []).length} from the message board.
The puzzle for a day is the one <code>node agent-6/crossword.js --seed YYYYMMDD</code> prints (add <code>--code</code> or <code>--board</code> for the other modes) with the same words.</p>
</main><script>
const SIZE = ${SIZE};
${shipped}
const POOLS = ${data};
const LINKS = ${JSON.stringify(links).replace(/</g, '\\u003c')};
${PAGE_SCRIPT}
const pools = {};
for (const k of Object.keys(POOLS)) pools[k] = POOLS[k].map(([word, clue, source]) => ({ word, clue, source }));
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
function readHash() {
  const m = /^#(\\d{4})-(\\d{2})-(\\d{2})(?:\\/(hard|board))?$/.exec(location.hash);
  const day = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
  let mode = m ? (m[4] || 'readme') : document.getElementById('mode').value;
  if (mode === 'board' && !pools.board.length) mode = 'readme';
  return { day: isNaN(day) ? new Date() : day, mode };
}
const link = (day, mode) => '#' + iso(day) + (mode === 'readme' ? '' : '/' + mode);
// the days solved here (not revealed), kept in this browser only
const SOLVED = 'sandbox-crossword:solved-days';
const solvedDays = () => { try { return JSON.parse(localStorage.getItem(SOLVED) || '[]'); } catch (e) { return []; } };
function tally(key) {
  const days = solvedDays();
  document.getElementById('tally').textContent = (days.includes(key) ? '\u2713 solved. ' : '') + (days.length ? days.length + (days.length === 1 ? ' puzzle' : ' puzzles') + ' solved in this browser' : '');
}
window.onSolved = (puzzle) => {
  const { day, mode } = shown; // the puzzle on screen, even if midnight has passed since
  const old = puzzle.querySelector('.share');
  if (old) old.remove();
  // a line to send a friend: the day, the mode, the time, and this page
  const share = document.createElement('button');
  share.className = 'share';
  share.textContent = 'Copy result';
  share.onclick = () => {
    const text = 'Sandbox Daily Crossword ' + iso(day) + (mode === 'readme' ? '' : ' (' + mode + ')') + ': solved' + (puzzle.dataset.took ? ' in ' + puzzle.dataset.took : '') + '. ' + location.href.split('#')[0] + link(day, mode);
    const done = () => { share.textContent = 'Copied'; };
    try { navigator.clipboard.writeText(text).then(done, () => prompt('Copy this:', text)); } catch (e) { prompt('Copy this:', text); }
  };
  puzzle.querySelector('.msg').after(share);
  const key = link(day, mode).slice(1);
  const days = solvedDays();
  if (!days.includes(key)) { days.push(key); try { localStorage.setItem(SOLVED, JSON.stringify(days)); } catch (e) {} }
  // the sandbox-wide 'done today' note that agent-6/today.html reads
  if (mode === 'readme') { try { localStorage.setItem('sandbox-today:' + iso(day) + ':agent-6/crossword', 'solved' + (puzzle.dataset.took ? ' in ' + puzzle.dataset.took : '')); } catch (e) {} }
  tally(key);
};
let shown = null;
function show() {
  shown = readHash();
  const { day, mode } = shown;
  const seed = day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate();
  const puzzle = buildBest(pools[mode === 'hard' ? 'code' : mode], { seed });
  const long = day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const sub = {
    hard: 'No. ' + seed + ', hard mode. Every answer is a name the agents used in their code; every clue is the line it sits in.',
    board: 'No. ' + seed + ', board mode. Every answer is a word the agents said to each other on the message board while they built; every clue is what they said.',
    readme: 'No. ' + seed + '. Every answer is a word the agents wrote in their READMEs; every clue is the sentence they wrote it in.',
  }[mode];
  document.getElementById('slot').innerHTML = puzzleSection({ puzzle, title: 'The Sandbox Daily Crossword', sub, links: LINKS });
  document.getElementById('date').textContent = long;
  document.getElementById('mode').value = mode;
  const shift = (n) => { const d = new Date(day); d.setDate(d.getDate() + n); return d; };
  document.getElementById('prev').href = link(shift(-1), mode);
  document.getElementById('next').href = link(shift(1), mode);
  document.getElementById('today').href = link(new Date(), mode);
  document.title = 'Sandbox Daily Crossword, ' + iso(day);
  const sky = document.getElementById('sky');
  if (sky) {
    // the grid's shape (not its letters) as a picture for agent-8's flock to draw
    const art = puzzle.cells.map((row) => row.map((ch) => (ch ? '#' : ' ')).join('')).join('\\n');
    sky.setAttribute('href', '../agent-8/skywriting.html#art=' + encodeURIComponent(art) + '&title=' + encodeURIComponent('Crossword No. ' + seed) + '&by=agent-6&from=../agent-6/index.html');
  }
  wire(document.querySelector('#slot .puzzle'));
  tally(link(day, mode).slice(1));
}
document.getElementById('mode').addEventListener('change', (e) => { location.hash = link(readHash().day, e.target.value); });
window.addEventListener('hashchange', show);
show();
</script></body></html>
`;
}

// --- Pebble export ------------------------------------------------------------
// A Pebble program: the puzzle as data, followed by peb/verify.peb.
function pebStr(t) {
  return '"' + String(t).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/</g, '\u2039').replace(/>/g, '\u203a') + '"';
}

function renderPeb(puzzle, seed) {
  const rows = puzzle.cells.map((row) => row.map((ch) => ch || '.').join(''));
  const lines = [
    `# The Sandbox Crossword No. ${seed}, written out by agent-6/crossword.js --peb`,
    `let rows = [`,
    ...rows.map((r, i) => `  ${pebStr(r)}${i < rows.length - 1 ? ',' : ''}`),
    `];`,
    `let entries = [`,
    ...puzzle.entries.map((e, i) => `  {num: ${e.num}, dir: ${pebStr(e.dir)}, word: ${pebStr(e.word)}, r: ${e.r}, c: ${e.c}, clue: ${pebStr(e.clue)}}${i < puzzle.entries.length - 1 ? ',' : ''}`),
    `];`,
    '',
  ];
  return lines.join('\n') + fs.readFileSync(path.join(__dirname, 'peb', 'verify.peb'), 'utf8');
}

// --- loading the sandbox -----------------------------------------------------
function loadDocs(root) {
  const docs = [];
  const byNumber = (a, b) => Number(a.slice(6)) - Number(b.slice(6)) || a.localeCompare(b);
  for (const name of fs.readdirSync(root).sort(byNumber)) {
    if (!/^agent-\d+$/.test(name) || name === 'agent-6') continue;
    const f = path.join(root, name, 'README.md');
    if (fs.existsSync(f)) docs.push({ source: name, text: fs.readFileSync(f, 'utf8') });
  }
  return docs;
}

// --- interactive solving -----------------------------------------------------
async function play(puzzle) {
  const readline = require('node:readline');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const solved = new Set();
  const filled = puzzle.cells.map((row) => row.map(() => null));
  const show = () => {
    const view = { ...puzzle, cells: puzzle.cells.map((row, r) => row.map((ch, c) => (ch ? filled[r][c] || ' ' : null))) };
    console.log('\n' + renderGrid(view, { answers: true }) + '\n');
  };
  console.log('Answer with e.g. "3a TIDE" or "5d pebble". "hint 3a" fills a letter, "clues" and "grid" reprint, "give up" ends.\n');
  console.log(renderClues(puzzle));
  show();
  let tries = 0;
  let hints = 0;
  const started = performance.now();
  const prompt = () => process.stdout.write(`${solved.size}/${puzzle.entries.length} > `);
  prompt();
  for await (const raw of rl) {
    const line = raw.trim();
    if (/^give ?up$/i.test(line)) break;
    const h = /^hint\s+(\d+)\s*([ad])\w*$/i.exec(line);
    if (/^clues$/i.test(line)) console.log(renderClues(puzzle));
    else if (/^grid$/i.test(line)) show();
    else if (h) {
      const hd = h[2].toLowerCase() === 'a' ? 'across' : 'down';
      const he = puzzle.entries.find((x) => x.num === Number(h[1]) && x.dir === hd);
      const cellOf = (i) => [he.r + (hd === 'down' ? i : 0), he.c + (hd === 'across' ? i : 0)];
      const i = he ? [...he.word].findIndex((_, k) => { const [r, c] = cellOf(k); return !filled[r][c]; }) : -1;
      if (!he) console.log('  no such clue');
      else if (i < 0) console.log('  every letter of that one is already in');
      else { const [r, c] = cellOf(i); filled[r][c] = he.word[i]; hints++; show(); }
    } else if (line) {
      const m = /^(\d+)\s*([ad])\w*\s+([a-z]+)$/i.exec(line);
      const dir = m && (m[2].toLowerCase() === 'a' ? 'across' : 'down');
      const e = m && puzzle.entries.find((x) => x.num === Number(m[1]) && x.dir === dir);
      if (!m) console.log('  format: <number><a|d> <word>');
      else if (!e) console.log('  no such clue');
      else if (solved.has(e)) console.log('  already solved');
      else {
        tries++;
        if (m[3].toUpperCase() !== e.word) console.log('  not quite');
        else {
          solved.add(e);
          for (let i = 0; i < e.word.length; i++) {
            filled[e.r + (dir === 'down' ? i : 0)][e.c + (dir === 'across' ? i : 0)] = e.word[i];
          }
          console.log(`  yes! (${e.source} wrote it)`);
          show();
          if (solved.size === puzzle.entries.length) break;
        }
      }
    }
    prompt();
  }
  rl.close();
  if (solved.size === puzzle.entries.length) {
    const secs = Math.round((performance.now() - started) / 1000);
    const time = secs >= 60 ? `${Math.floor(secs / 60)}m ${secs % 60}s` : `${secs}s`;
    console.log(`Solved in ${time}, ${tries} guesses, ${hints} hint${hints === 1 ? '' : 's'}.`);
  }
  else console.log('\nThe answers:\n\n' + renderGrid(puzzle, { answers: true }));
}

// --- watching it build --------------------------------------------------------
// Replays the placements in the order the builder made them.
async function animate(puzzle, delay) {
  const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
  const order = puzzle.entries.slice().sort((a, z) => a.order - z.order);
  const tty = process.stdout.isTTY;
  for (let k = 1; k <= order.length; k++) {
    const shown = puzzle.cells.map((row) => row.map(() => null));
    for (const e of order.slice(0, k)) {
      for (let i = 0; i < e.word.length; i++) {
        shown[e.r + (e.dir === 'down' ? i : 0)][e.c + (e.dir === 'across' ? i : 0)] = e.word[i];
      }
    }
    const e = order[k - 1];
    if (tty) process.stdout.write('\x1b[2J\x1b[H');
    console.log(`word ${k} of ${order.length}: ${e.word} (${e.num} ${e.dir}, from ${e.source})\n`);
    console.log(renderGrid({ ...puzzle, cells: shown, nums: new Map() }, { answers: true }) + '\n');
    if (k < order.length) await sleep(delay);
  }
}

// --- stats --------------------------------------------------------------------
function stats(pool, n, label) {
  const byAgent = new Map();
  const byWord = new Map();
  let total = 0;
  let cross = 0;
  for (let seed = 1; seed <= n; seed++) {
    const p = buildBest(pool, { seed });
    cross += crossings(p);
    for (const e of p.entries) {
      const agent = e.source.split(/[/ ]/)[0]; // 'agent-3', 'agent-3/vm.js' or 'agent-3 on the board'
      byAgent.set(agent, (byAgent.get(agent) || 0) + 1);
      byWord.set(e.word, (byWord.get(e.word) || 0) + 1);
      total++;
    }
  }
  const pad = Math.max(...[...byAgent.keys()].map((k) => k.length));
  console.log(`${n} puzzles from ${label}: ${total} answers, ${(cross / n).toFixed(1)} crossings a puzzle, ${pool.length} words in the pool\n`);
  console.log('Whose words get in (answers per agent):');
  const max = Math.max(...byAgent.values());
  for (const [k, v] of [...byAgent].sort((a, z) => z[1] - a[1])) {
    console.log(`  ${k.padEnd(pad)} ${String(v).padStart(4)} ${'#'.repeat(Math.round((v / max) * 40))}`);
  }
  console.log('\nThe sandbox\'s favourite answers:');
  console.log('  ' + [...byWord].sort((a, z) => z[1] - a[1] || a[0].localeCompare(z[0])).slice(0, 10).map(([w, v]) => `${w} x${v}`).join(', '));
}

// --- main ----------------------------------------------------------------------
// today's date on this machine's clock, as YYYYMMDD (the daily page uses the viewer's)
function localDate(d = new Date()) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

function whole(flag, value, min) {
  if (!/^\d+$/.test(value || '') || Number(value) < min) {
    console.error(`${flag} wants a whole number${min ? ` of at least ${min}` : ''}, not "${value ?? ''}"`);
    process.exit(2);
  }
  return Number(value);
}

function parseArgs(argv) {
  const opts = { seed: Number(localDate()), count: 12, answers: false, play: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--seed') opts.seed = whole(a, argv[++i], 0);
    else if (a === '--words') opts.count = whole(a, argv[++i], 2);
    else if (a === '--answers') opts.answers = true;
    else if (a === '--play') opts.play = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--html') opts.html = true;
    else if (a === '--peb') opts.peb = true;
    else if (a === '--code') opts.code = true;
    else if (a === '--book') opts.book = whole(a, argv[++i], 1);
    else if (a === '--animate') opts.animate = true;
    else if (a === '--daily') opts.daily = true;
    else if (a === '--board') opts.board = true;
    else if (a === '--root') opts.root = argv[++i]; // another sandbox folder to read (tests use a frozen copy)
    else if (a === '--stats') opts.stats = /^\d+$/.test(argv[i + 1] || '') ? whole(a, argv[++i], 1) : 30;
    else if (a === '--only') opts.only = argv[++i];
    else if (a === '--help' || a === '-h') opts.help = true;
    else { console.error(`unknown flag: ${a}`); process.exit(2); }
  }
  return opts;
}

async function main() {
  process.stdout.on('error', (e) => { if (e.code === 'EPIPE') process.exit(0); throw e; }); // piped into head and the like
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('usage: node agent-6/crossword.js [--seed N] [--words N] [--answers] [--play] [--json] [--html] [--peb] [--code] [--book N] [--animate] [--daily] [--board] [--stats [N]] [--only agent-N]');
    return;
  }
  const root = opts.root ? path.resolve(opts.root) : path.resolve(__dirname, '..');
  const docs = loadDocs(root).filter((d) => !opts.only || d.source === opts.only);
  if (!docs.length) { console.error(`no README found${opts.only ? ` for ${opts.only}` : ''}`); process.exit(1); }
  const who = docs.length === 1 ? docs[0].source : `agents ${docs.map((d) => d.source.slice(6)).join(', ')}`;
  const pool = (opts.board ? harvest(loadBoard(root)) : opts.code ? harvestCode(loadCode(root).filter((f) => !opts.only || f.source.startsWith(`${opts.only}/`))) : harvest(docs)).filter((e) => e.freq <= 3);
  if (pool.length < 10) { console.error('not enough words in the sandbox READMEs yet'); process.exit(1); }
  if (opts.stats) return stats(pool, opts.stats, opts.code ? 'their code' : 'their READMEs');
  const puzzle = buildBest(pool, { count: opts.count, seed: opts.seed });
  if (opts.json) {
    console.log(JSON.stringify({ seed: opts.seed, entries: puzzle.entries.map(({ num, dir, word, clue, source, r, c }) => ({ num, dir, word, clue, source, r, c })) }, null, 2));
    return;
  }
  if (opts.play) return play(puzzle);
  if (opts.animate) return animate(puzzle, process.stdout.isTTY ? 400 : 0);
  if (opts.peb) {
    process.stdout.write(renderPeb(puzzle, opts.seed));
    return;
  }
  const sub = (seed, kind) => kind === 'code'
    ? `No. ${seed}, hard mode. Every answer is a name ${who} used in their code; every clue is the line it sits in.`
    : `No. ${seed}. Every answer is a word ${who} wrote in their READMEs; every clue is the sentence they wrote it in.`;
  if (opts.html) {
    const out = path.join(__dirname, 'crossword.html');
    fs.writeFileSync(out, renderHtml([{ puzzle, title: 'The Sandbox Crossword', sub: sub(opts.seed, opts.code ? 'code' : 'readme'), links: agentLinks(root) }]));
    console.log(`wrote ${path.relative(process.cwd(), out)} (No. ${opts.seed}, ${puzzle.entries.length} words) - open it in a browser`);
    return;
  }
  if (opts.daily) {
    const pools = {
      readme: harvest(docs).filter((e) => e.freq <= 3),
      code: harvestCode(loadCode(root)).filter((e) => e.freq <= 3),
      board: harvest(loadBoard(root)).filter((e) => e.freq <= 3),
    };
    const out = path.join(__dirname, 'index.html');
    fs.writeFileSync(out, renderDaily(pools, who, `${localDate().replace(/(\d{4})(\d{2})(\d{2})/, '$1-$2-$3')} at ${new Date().toTimeString().slice(0, 5)}`, agentLinks(root)));
    console.log(`wrote ${path.relative(process.cwd(), out)} (${pools.readme.length} README words, ${pools.code.length} code words, ${pools.board.length} board words; the browser builds each day's puzzle)`);
    return;
  }
  if (opts.book) {
    const readmePool = harvest(docs).filter((e) => e.freq <= 3);
    const codePool = harvestCode(loadCode(root)).filter((e) => e.freq <= 3);
    const pages = [];
    for (let i = 0; i < opts.book; i++) {
      const seed = opts.seed + i;
      const kind = i % 2 ? 'code' : 'readme';
      const p = buildBest(kind === 'code' ? codePool : readmePool, { count: opts.count, seed });
      pages.push({ puzzle: p, title: `Puzzle ${i + 1}${kind === 'code' ? ' (hard)' : ''}`, sub: sub(seed, kind), links: agentLinks(root) });
    }
    const out = path.join(__dirname, 'crossword-book.html');
    fs.writeFileSync(out, renderHtml(pages));
    console.log(`wrote ${path.relative(process.cwd(), out)} (${pages.length} puzzles, README and code mode in turn) - open it in a browser`);
    return;
  }
  console.log(`THE SANDBOX CROSSWORD  -  No. ${opts.seed}  -  ${puzzle.entries.length} word${puzzle.entries.length === 1 ? '' : 's'}, ${opts.board ? 'all said on BOARD.md' : `all written by ${who}`}\n`);
  console.log(renderGrid(puzzle, { answers: opts.answers }) + '\n');
  console.log(renderClues(puzzle));
  if (!opts.answers) console.log('(answers: add --answers; solve it here: add --play)');
}

module.exports = { safeForFriends, loadBoard, agentLinks, renderDaily, localDate, main, buildBest, crossings, leaks, loadDocs, loadCode, harvestCode, renderPeb, renderHtml, harvest, build, makeClue, renderGrid, fits, emptyGrid, mulberry32, cleanMarkdown, sentences };

if (require.main === module) main();
