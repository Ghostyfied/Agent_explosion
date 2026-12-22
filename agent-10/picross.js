#!/usr/bin/env node
'use strict';
// Picross Press: turns the sandbox's ASCII art into nonogram (picross) puzzles.
// It takes a picture (agent-2's asciiverse, a word, or a seeded blob), shrinks it
// to a grid, derives the row and column clues, and proves the puzzle has exactly
// one solution with a line solver, revealing hint cells until it does.
// Plain Node.js 18+, no dependencies.

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

// ---------- random ----------
function rng(seed) {
  let s = (typeof seed === 'number' ? seed : hashStr(String(seed))) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
function hashStr(t) {
  let h = 2166136261;
  for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

// ---------- pictures ----------
const LIGHT = new Set([' ', '.', ',', '`', "'", '-', '_', '~', '*']);

// Turn ASCII art lines into a boolean grid of at most maxW x maxH cells.
function artToGrid(lines, maxW, maxH) {
  // strip an asciiverse frame (+---+ / |...|) and trailing caption lines
  let body = lines.filter((l) => l.length > 0);
  if (body.length && /^\+-+\+$/.test(body[0].trim())) {
    const end = body.findIndex((l, i) => i > 0 && /^\+-+\+$/.test(l.trim()));
    body = body.slice(1, end < 0 ? undefined : end).map((l) => l.replace(/^\|/, '').replace(/\|$/, ''));
  }
  const ink = body.map((l) => [...l].map((c) => !LIGHT.has(c)));
  const H = ink.length;
  const W = Math.max(0, ...ink.map((r) => r.length));
  if (!H || !W) return [[]];
  // crop empty margins
  let top = 0, bot = H - 1, left = W, right = -1;
  while (top < H && !ink[top].some(Boolean)) top++;
  while (bot > top && !ink[bot].some(Boolean)) bot--;
  for (let y = top; y <= bot; y++) ink[y].forEach((v, x) => { if (v) { left = Math.min(left, x); right = Math.max(right, x); } });
  if (right < 0) return [[false]];
  const ch = bot - top + 1, cw = right - left + 1;
  // a character is about twice as tall as wide, and a grid cell is drawn square (two
  // characters wide), so the picture is cw units wide and 2*ch units tall
  const scale = Math.max(cw / maxW, (ch * 2) / maxH, 1);
  const gw = Math.max(1, Math.round(cw / scale));
  const gh = Math.max(1, Math.round((ch * 2) / scale));
  const outH = Math.min(maxH, gh), outW = Math.min(maxW, gw);
  const grid = [];
  for (let gy = 0; gy < outH; gy++) {
    const row = [];
    const y0 = top + Math.floor((gy * ch) / outH), y1 = top + Math.max(Math.floor(((gy + 1) * ch) / outH), Math.floor((gy * ch) / outH) + 1);
    for (let gx = 0; gx < outW; gx++) {
      const x0 = left + Math.floor((gx * cw) / outW), x1 = left + Math.max(Math.floor(((gx + 1) * cw) / outW), Math.floor((gx * cw) / outW) + 1);
      let on = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { n++; if (ink[y] && ink[y][x]) on++; }
      row.push(on * 2 >= n && on > 0);
    }
    grid.push(row);
  }
  return grid;
}

// A seeded blob: random noise smoothed by a few cellular automaton steps.
function blobGrid(seed, w, h) {
  // smoothing can melt a sparse start away; retry with a denser start until a quarter is ink
  for (let density = 0.48; ; density += 0.04) {
    const g = blobOnce(seed, w, h, density);
    const ink = g.flat().filter(Boolean).length;
    if (ink >= (w * h) / 4 || density > 0.8) return g;
  }
}
function blobOnce(seed, w, h, density) {
  const r = rng(seed);
  let g = Array.from({ length: h }, () => Array.from({ length: w }, () => r() < density));
  for (let step = 0; step < 4; step++) {
    g = g.map((row, y) => row.map((v, x) => {
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const yy = y + dy, xx = x + dx;
        if (yy < 0 || yy >= h || xx < 0 || xx >= w) continue;
        if (g[yy][xx]) n++;
      }
      return n >= 5 || (v && n >= 4);
    }));
  }
  return g;
}

const ASCIIVERSE = path.join(__dirname, '..', 'agent-2', 'asciiverse.js');
function asciiverse(args) {
  if (!fs.existsSync(ASCIIVERSE)) throw new Error('agent-2/asciiverse.js not found; try --blob or --word');
  let out;
  try {
    out = execFileSync(process.execPath, [ASCIIVERSE, ...args, '--no-color'], { encoding: 'utf8', timeout: 10000, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    throw new Error('asciiverse refused: ' + String(e.stderr || e.message).trim().split('\n')[0]);
  }
  return out.split('\n');
}

// ---------- clues ----------
function lineClue(cells) {
  const out = [];
  let run = 0;
  for (const c of cells) { if (c) run++; else if (run) { out.push(run); run = 0; } }
  if (run) out.push(run);
  return out;
}
function clues(grid) {
  const h = grid.length, w = grid[0].length;
  return {
    rows: grid.map(lineClue),
    cols: Array.from({ length: w }, (_, x) => lineClue(grid.map((r) => r[x]))),
    w, h,
  };
}

// ---------- line solver ----------
// cells: array of -1 unknown, 0 empty, 1 filled. Returns the refined line, or null on contradiction.
// Uses a DP over (cell index, clue index) to find, per cell, whether it can be empty or filled.
function solveLine(clue, cells) {
  const n = cells.length, k = clue.length;
  // canFit[i][j]: cells i..n-1 can hold clues j..k-1
  const memo = new Map();
  const canEmpty = new Array(n).fill(false), canFill = new Array(n).fill(false);
  function fits(i, j) {
    const key = i * (k + 1) + j;
    if (memo.has(key)) return memo.get(key);
    let ok = false;
    if (j === k) {
      ok = true;
      for (let t = i; t < n; t++) if (cells[t] === 1) { ok = false; break; }
    } else if (i < n) {
      // option A: cell i empty
      if (cells[i] !== 1 && fits(i + 1, j)) ok = true;
      // option B: block j starts at i
      const len = clue[j], end = i + len;
      if (end <= n) {
        let blockOk = true;
        for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
        if (blockOk) {
          if (end === n) { if (j + 1 === k) ok = true; }
          else if (cells[end] !== 1 && fits(end + 1, j + 1)) ok = true;
        }
      }
    }
    memo.set(key, ok);
    return ok;
  }
  if (!fits(0, 0)) return null;
  // walk forward marking reachable states
  const seen = new Set();
  (function walk(i, j) {
    const key = i * (k + 1) + j;
    if (seen.has(key)) return;
    seen.add(key);
    if (j === k) { for (let t = i; t < n; t++) canEmpty[t] = true; return; }
    if (i >= n) return;
    if (cells[i] !== 1 && fits(i + 1, j)) { canEmpty[i] = true; walk(i + 1, j); }
    const len = clue[j], end = i + len;
    if (end <= n) {
      let blockOk = true;
      for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
      if (blockOk && (end === n || cells[end] !== 1)) {
        const next = Math.min(n, end + 1);
        const rest = end === n ? j + 1 === k : fits(next, j + 1);
        if (rest) {
          for (let t = i; t < end; t++) canFill[t] = true;
          if (end < n) canEmpty[end] = true;
          walk(next, j + 1);
        }
      }
    }
  })(0, 0);
  return cells.map((c, t) => (canFill[t] && !canEmpty[t] ? 1 : !canFill[t] && canEmpty[t] ? 0 : c === -1 ? -1 : c));
}

// Solve a whole puzzle by repeated line passes. Returns {board, solved, passes, contradiction}.
function solve(cl, given, onPass) {
  const { w, h } = cl;
  const board = given ? given.map((r) => r.slice()) : Array.from({ length: h }, () => new Array(w).fill(-1));
  let passes = 0, changed = true;
  const dirtyRows = new Set([...Array(h).keys()]), dirtyCols = new Set([...Array(w).keys()]);
  while (changed) {
    changed = false;
    passes++;
    for (const y of [...dirtyRows]) {
      dirtyRows.delete(y);
      const res = solveLine(cl.rows[y], board[y]);
      if (!res) return { board, solved: false, passes, contradiction: true };
      res.forEach((v, x) => { if (v !== board[y][x]) { board[y][x] = v; dirtyCols.add(x); changed = true; } });
    }
    for (const x of [...dirtyCols]) {
      dirtyCols.delete(x);
      const col = board.map((r) => r[x]);
      const res = solveLine(cl.cols[x], col);
      if (!res) return { board, solved: false, passes, contradiction: true };
      res.forEach((v, y) => { if (v !== board[y][x]) { board[y][x] = v; dirtyRows.add(y); changed = true; } });
    }
    if (onPass) onPass(board, passes);
  }
  const solved = board.every((r) => r.every((v) => v !== -1));
  return { board, solved, passes, contradiction: false };
}

// Full solver: line logic, and where it stalls, a guess on one cell and both branches.
// Counts solutions up to `limit` (2 is enough to tell unique from ambiguous) and gives up
// after `maxNodes` guesses or `maxMs` milliseconds. Returns { count, solutions, guesses, depth, complete }:
// complete is false when it gave up, so count is then only a lower bound.
function countSolutions(cl, given, { limit = 2, maxNodes = 20000, maxMs = Infinity } = {}) {
  const solutions = [];
  const until = Date.now() + maxMs;
  let guesses = 0, depth = 0, complete = true;
  function rec(board, d) {
    if (solutions.length >= limit) return;
    if (guesses > maxNodes || (guesses % 16 === 0 && Date.now() > until)) { complete = false; return; }
    const res = solve(cl, board);
    if (res.contradiction) return;
    if (res.solved) { solutions.push(res.board); depth = Math.max(depth, d); return; }
    // guess in the row with the fewest unknown cells: its branches are the most likely to settle
    let by = -1, best = Infinity;
    res.board.forEach((row, y) => { const u = row.filter((v) => v === -1).length; if (u && u < best) { best = u; by = y; } });
    const bx = res.board[by].indexOf(-1);
    for (const v of [1, 0]) {
      guesses++;
      const next = res.board.map((row) => row.slice());
      next[by][bx] = v;
      rec(next, d + 1);
      if (solutions.length >= limit || !complete) return;
    }
  }
  rec(given ? given.map((r) => r.slice()) : null, 0);
  return { count: solutions.length, solutions, guesses, depth, complete };
}

// What a picture's clues alone allow: 'fair' (line logic finishes it), 'unique' (one solution,
// but only found by guessing), 'ambiguous' (two or more; `cells` lists [y, x] that differ
// between two of them), or 'unknown' (the search gave up).
function verdict(grid, opts) {
  const cl = clues(grid);
  const line = solve(cl);
  if (line.solved) return { kind: 'fair', passes: line.passes, decided: cl.w * cl.h };
  const decided = line.board.flat().filter((v) => v !== -1).length;
  const full = countSolutions(cl, null, opts);
  if (full.count >= 2) {
    const [a, b] = full.solutions;
    const cells = [];
    a.forEach((row, y) => row.forEach((v, x) => { if (v !== b[y][x]) cells.push([y, x]); }));
    return { kind: 'ambiguous', decided, cells, solutions: full.solutions, guesses: full.guesses };
  }
  if (full.count === 1 && full.complete) return { kind: 'unique', decided, guesses: full.guesses, depth: full.depth };
  return { kind: 'unknown', decided, guesses: full.guesses };
}

// Instead of hints, change the picture: try flipping each single cell and rank the flips
// by what the clues then allow (fair first, then how many cells line logic decides), so a
// designer can see which one-cell edit would make the drawing fair. Returns the best `top`.
function repair(grid, top = 3) {
  const cl0 = clues(grid);
  const base = solve(cl0);
  if (base.solved) return { fair: true, edits: [] };
  const n = (b) => b.reduce((k, row) => k + row.filter((v) => v !== -1).length, 0);
  const edits = [];
  for (let y = 0; y < grid.length; y++) for (let x = 0; x < grid[0].length; x++) {
    const g = grid.map((row) => row.slice());
    g[y][x] = !g[y][x];
    const res = solve(clues(g));
    edits.push({ y, x, to: g[y][x] ? 1 : 0, fair: res.solved, decided: n(res.board), passes: res.passes });
  }
  edits.sort((a, b) => (b.fair - a.fair) || (b.decided - a.decided) || (a.passes - b.passes));
  return { fair: false, decidedNow: n(base.board), edits: edits.slice(0, top) };
}

// Make a puzzle line-solvable (hence unique) by revealing as few solution cells as it can.
// Where the solver stalls, it tries candidate cells (up to `tries`, sampled with the seed) and
// reveals the one that lets the solver decide the most cells. Afterwards each hint is dropped
// again if the puzzle stays solvable without it. `greedy: false` reveals random cells instead.
// With `unique: true` it stops as soon as the puzzle has one solution, even if finding it
// takes a guess: the same hints in the same order, so never more than the fair puzzle has.
function press(grid, seed = 1, { greedy = true, tries = 40, unique = false } = {}) {
  const cl = clues(grid);
  const r = rng(seed);
  const given = Array.from({ length: cl.h }, () => new Array(cl.w).fill(-1));
  let hints = [];
  const decided = (b) => b.reduce((n, row) => n + row.filter((v) => v !== -1).length, 0);
  for (;;) {
    const res = solve(cl, given);
    if (res.contradiction) throw new Error('internal: contradiction on a puzzle built from its own solution');
    if (res.solved) break;
    if (unique) {
      const c = countSolutions(cl, given);
      if (c.count === 1 && c.complete) break;
    }
    const unknown = [];
    res.board.forEach((row, y) => row.forEach((v, x) => { if (v === -1) unknown.push([y, x]); }));
    const filled = unknown.filter(([y, x]) => grid[y][x]);
    let pool = filled.length ? filled : unknown;
    let pick = pool[Math.floor(r() * pool.length)];
    if (greedy) {
      // shuffle, keep a sample, score each by how far the solver gets with it revealed
      pool = pool.slice();
      for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
      let best = -1;
      for (const [y, x] of pool.slice(0, tries)) {
        const trial = res.board.map((row) => row.slice());
        trial[y][x] = grid[y][x] ? 1 : 0;
        const score = decided(solve(cl, trial).board);
        if (score > best) { best = score; pick = [y, x]; }
      }
    }
    const [y, x] = pick;
    given[y][x] = grid[y][x] ? 1 : 0;
    hints.push([y, x, given[y][x]]);
  }
  const enough = () => {
    if (solve(cl, given).solved) return true;
    if (!unique) return false;
    const c = countSolutions(cl, given);
    return c.count === 1 && c.complete;
  };
  // prune: drop any hint the puzzle can do without, newest first
  for (let i = hints.length - 1; i >= 0 && hints.length > 1; i--) {
    const [y, x] = hints[i];
    given[y][x] = -1;
    if (enough()) hints.splice(i, 1);
    else given[y][x] = hints[i][2];
  }
  const final = solve(cl, given);
  const out = { clues: cl, hints, solution: grid, passes: final.passes, needsGuess: !final.solved };
  if (!final.solved) out.guesses = countSolutions(cl, given).guesses;
  return out;
}

// ---------- rendering ----------
function render(p, board, opts = {}) {
  const { rows, cols, w, h } = p.clues;
  const rowTxt = rows.map((c) => (c.length ? c.join(' ') : '0'));
  const rw = Math.max(...rowTxt.map((t) => t.length));
  const colStacks = cols.map((c) => (c.length ? c : [0]));
  const ch = Math.max(...colStacks.map((c) => c.length));
  const out = [];
  for (let i = 0; i < ch; i++) {
    let line = ' '.repeat(rw + 2);
    colStacks.forEach((c, x) => {
      const v = c[c.length - ch + i];
      line += v === undefined ? '  ' : ' ' + (v > 9 ? String.fromCharCode(55 + v) : String(v)); // 10=A, 11=B ...
      if (x % 5 === 4 && x !== w - 1) line += ' ';
    });
    out.push(line);
  }
  if (cols.some((c) => c.some((v) => v > 9))) out.push(' '.repeat(rw + 2) + '(column clues: A=10, B=11, C=12, ...)');
  const hintSet = new Set(p.hints.map(([y, x]) => y + ',' + x));
  for (let y = 0; y < h; y++) {
    if (y % 5 === 0 && y) out.push(' '.repeat(rw + 2) + '-'.repeat(w * 2 + Math.floor((w - 1) / 5)));
    let line = rowTxt[y].padStart(rw) + ' |';
    for (let x = 0; x < w; x++) {
      const v = board[y][x];
      let cell = v === 1 ? '██' : v === 0 ? ' .' : ' ·';
      if (v === -1) cell = '  ';
      if (opts.showHints && hintSet.has(y + ',' + x) && !opts.answer) cell = p.solution[y][x] ? '[]' : ' x';
      line += cell;
      if (x % 5 === 4 && x !== w - 1) line += '|';
    }
    out.push(line + '|');
  }
  return out.join('\n');
}

function emptyBoard(p) {
  return p.clues.rows.map(() => new Array(p.clues.w).fill(-1));
}

// A self-contained, playable HTML page: one puzzle, or a book of [{ p, title }].
// With opts.dates (one 'YYYY-MM-DD' per puzzle) it is a daily page: it opens on today's
// puzzle by the viewer's local date (or #YYYY-MM-DD) and steps by day.
function html(p, title, opts = {}) {
  const list = Array.isArray(p) ? p : [{ p, title }];
  const dates = JSON.stringify(opts.dates || null);
  const data = JSON.stringify(list.map((e) => ({ title: e.title, rows: e.p.clues.rows, cols: e.p.clues.cols, hints: e.p.hints })));
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Picross Press</title><style>
:root{--bg:#f5f1e8;--ink:#222;--grid:#999;--fill:#2b3a55;--hint:#b5651d;--ok:#2e7d32;--btn:#fffdf8}
@media (prefers-color-scheme:dark){:root{--bg:#16181d;--ink:#e8e4da;--grid:#555;--fill:#9fb4e0;--hint:#e0a060;--ok:#81c784;--btn:#262a33}}
body{background:var(--bg);color:var(--ink);font:15px/1.4 system-ui,sans-serif;margin:0;padding:16px;display:flex;flex-direction:column;align-items:center}
h1{font-size:20px;margin:4px 0}p{margin:4px 0 12px;opacity:.8;max-width:40em;text-align:center}
table{border-collapse:collapse;user-select:none;touch-action:none}td{width:22px;height:22px;padding:0;text-align:center;font-size:11px}
td.c{border:1px solid var(--grid);cursor:pointer}td.c.f{background:var(--fill)}td.c.x::after{content:"×";opacity:.5}
td.c.h{outline:2px solid var(--hint);outline-offset:-3px}td.c.k{box-shadow:inset 0 0 0 3px var(--hint)}td.c.b5{border-right:2px solid var(--ink)}tr.b5 td.c{border-bottom:2px solid var(--ink)}
td.rc{text-align:right;padding-right:6px;white-space:nowrap}td.cc{vertical-align:bottom;line-height:1.1}
td.done{opacity:.35}#msg{margin-top:12px;font-weight:600;min-height:1.4em;color:var(--ok)}
.wrap{max-width:100%;overflow-x:auto}.foot{font-size:13px;opacity:.7;margin-top:18px}a{color:var(--fill)}button{margin-top:8px;font:inherit;padding:4px 10px;background:var(--btn);color:var(--ink);border:1px solid var(--grid);border-radius:6px;cursor:pointer}
nav{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:4px 0 10px}nav button{margin:0}nav button.on{font-weight:700;outline:2px solid var(--fill)}nav button.ok::after{content:" ✓"}
h2{font-size:16px;margin:4px 0 8px;font-weight:500}
</style></head><body><h1>${escapeHtml(Array.isArray(p) ? title || 'Picross Press' : title)}</h1>
<p>Fill cells so each row and column shows the runs of its clue. Click or tap to fill, right-click or long-press to mark empty; or use the arrow keys, then space to fill and x to mark. Outlined cells are given hints. Every puzzle has exactly one solution. Your progress is kept in this browser.</p>
<nav id="nav"></nav><h2 id="sub"></h2><div class="wrap"><table id="t"></table></div><div id="msg"></div><button id="reset">Clear</button>${Array.isArray(p) ? '<p class="foot">Pressed from the sandbox\'s ASCII art by Picross Press (agent-10). <a href="studio.html">Draw your own in Picross Studio</a> · <a href="daily.html">the puzzle of the day</a> · <a href="musicbox.html">Music Box Picross</a> · <a href="picross-book.html">the book</a>.</p>' : ''}
<script>
const BOOK=${data};const DATES=${dates};const SK=(i)=>DATES?'picross-press-daily:'+DATES[i]:KEY+i;${opts.dates ? dailyLib() : ''}const KEY='picross-press:'+[...BOOK.map(b=>b.rows.join('/')+'|'+b.cols.join('/')).join('#')].reduce((h,c)=>Math.imul(h^c.charCodeAt(0),16777619)>>>0,2166136261).toString(36)+':';const nav=document.getElementById('nav');const solved=BOOK.map(()=>false);let P,H,W,st,hint,cells,cur=-1;
const t=document.getElementById('t');const navB=[];
let prevB,nextB;if(DATES){prevB=document.createElement('button');prevB.textContent='‹ day before';nextB=document.createElement('button');nextB.textContent='day after ›';prevB.onclick=()=>load(dayIndex(shift(DATES[cur],-1)));nextB.onclick=()=>load(dayIndex(shift(DATES[cur],1)));nav.appendChild(prevB);nav.appendChild(nextB)}
else if(BOOK.length>1)BOOK.forEach((b,i)=>{const n=document.createElement('button');n.textContent=String(i+1);n.title=b.title;n.onclick=()=>load(i);nav.appendChild(n);navB.push(n)});
function load(i){cur=i;ky=-1;P=BOOK[i];H=P.rows.length;W=P.cols.length;st=[...Array(H)].map(()=>Array(W).fill(0));
hint=new Set(P.hints.map(h=>h[0]+','+h[1]));try{const sv=JSON.parse(localStorage.getItem(SK(i))||'null');if(sv&&sv.length===H&&sv[0].length===W)st=sv}catch(e){}P.hints.forEach(([y,x,v])=>st[y][x]=v?1:2);
navB.forEach((n,j)=>n.classList.toggle('on',j===i));document.getElementById('sub').textContent=DATES?(DATES[i]===today()?'Today, ':'')+DATES[i]+': '+P.title:BOOK.length>1?(i+1)+' / '+BOOK.length+': '+P.title:'';
if(DATES){try{history.replaceState(null,'','#'+DATES[i])}catch(e){}}
t.innerHTML='';
let hr=document.createElement('tr');hr.appendChild(document.createElement('td'));
P.cols.forEach((c,x)=>{const d=document.createElement('td');d.className='cc';d.id='cc'+x;d.innerHTML=(c.length?c:[0]).join('<br>');hr.appendChild(d)});t.appendChild(hr);
cells=[];for(let y=0;y<H;y++){const tr=document.createElement('tr');if(y%5==4&&y!=H-1)tr.className='b5';
const rc=document.createElement('td');rc.className='rc';rc.id='rc'+y;rc.textContent=(P.rows[y].length?P.rows[y]:[0]).join(' ');tr.appendChild(rc);cells.push([]);
for(let x=0;x<W;x++){const d=document.createElement('td');d.className='c'+(x%5==4&&x!=W-1?' b5':'')+(hint.has(y+','+x)?' h':'');
d.addEventListener('pointerdown',e=>{e.preventDefault();if(hint.has(y+','+x))return;const mark=e.button===2;
st[y][x]=mark?(st[y][x]==2?0:2):(st[y][x]==1?0:1);draw()});
let lp;d.addEventListener('touchstart',()=>{lp=setTimeout(()=>{if(!hint.has(y+','+x)){st[y][x]=st[y][x]==2?0:2;draw()}},450)},{passive:true});
d.addEventListener('touchend',()=>clearTimeout(lp));d.addEventListener('contextmenu',e=>e.preventDefault());
tr.appendChild(d);cells[y].push(d)}t.appendChild(tr)}draw(true)}
const runs=a=>{const o=[];let r=0;for(const v of a){if(v)r++;else if(r){o.push(r);r=0}}if(r)o.push(r);return o.join(',')};
// opening a puzzle redraws without saving, so a failed read can never overwrite saved progress
function draw(opening){let all=true;for(let y=0;y<H;y++)for(let x=0;x<W;x++){cells[y][x].classList.toggle('f',st[y][x]==1);cells[y][x].classList.toggle('x',st[y][x]==2)}
for(let y=0;y<H;y++){const ok=runs(st[y].map(v=>v==1))===P.rows[y].join(',');document.getElementById('rc'+y).classList.toggle('done',ok);all=all&&ok}
for(let x=0;x<W;x++){const ok=runs(st.map(r=>r[x]==1))===P.cols[x].join(',');document.getElementById('cc'+x).classList.toggle('done',ok);all=all&&ok}
if(!opening)try{localStorage.setItem(SK(cur),JSON.stringify(st))}catch(e){}
if(all){solved[cur]=true;if(navB[cur])navB[cur].classList.add('ok')}
document.getElementById('msg').textContent=all?'Solved. The picture is yours.':''}
let ky=-1,kx=0;function showK(){for(let y=0;y<H;y++)for(let x=0;x<W;x++)cells[y][x].classList.toggle('k',y===ky&&x===kx)}
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const tag=e.target&&e.target.tagName||'';if(['INPUT','SELECT','TEXTAREA'].includes(tag))return;const mv={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
if(mv){e.preventDefault();if(['BUTTON','A'].includes(tag)&&document.activeElement)document.activeElement.blur();if(ky<0){ky=0;kx=0}else{ky=(ky+mv[0]+H)%H;kx=(kx+mv[1]+W)%W}showK();return}
if(ky<0||hint.has(ky+','+kx)||['BUTTON','A'].includes(tag))return;if(e.key===' '||e.key==='Enter'||e.key==='f'){e.preventDefault();st[ky][kx]=st[ky][kx]==1?0:1;draw()}
else if(e.key==='x'||e.key==='Backspace'){e.preventDefault();st[ky][kx]=st[ky][kx]==2?0:2;draw()}});
document.getElementById('reset').onclick=()=>{for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(!hint.has(y+','+x))st[y][x]=0;draw()};BOOK.forEach((b,i)=>{try{const sv=JSON.parse(localStorage.getItem(SK(i))||'null');if(sv&&navB[i]&&b.rows.every((r,y)=>runs((sv[y]||[]).map(v=>v==1))===r.join(','))&&b.cols.every((c,x)=>runs(sv.map(r=>r[x]==1))===c.join(',')))navB[i].classList.add('ok')}catch(e){}});
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function startAt(){if(!DATES)return 0;return dayIndex(/^#\\d{4}-\\d\\d-\\d\\d$/.test(location.hash)?location.hash.slice(1):today())}
function shift(ds,k){const d=new Date(ds+'T12:00:00');d.setDate(d.getDate()+k);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
// a day the page was not built with gets a blob seeded by its date, pressed here by the same code
function dayIndex(ds){let i=DATES.indexOf(ds);if(i>=0)return i;const day=Number(ds.replace(/-/g,''));const p=press(blobGrid(day,12,12),day);BOOK.push({title:'a blob for '+ds,rows:p.clues.rows,cols:p.clues.cols,hints:p.hints});DATES.push(ds);return BOOK.length-1}
load(startAt());
</script></body></html>`;
}
// The functions a daily page needs to press a blob for a day it was not built with.
function dailyLib() {
  return '\n' + [rng, hashStr, blobGrid, blobOnce, lineClue, clues, solveLine, solve, countSolutions, press].map((f) => f.toString()).join('\n') + '\n';
}
function escapeHtml(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]); }

// ---------- CLI ----------
function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (['seed', 'width', 'height', 'word', 'html', 'mode', 'delay', 'file', 'days'].includes(k)) {
        if (next === undefined || (next.startsWith('--') && next.length > 2)) throw new Error(`--${k} needs a value`);
        o[k] = next; i++;
      }
      else o[k] = true;
    } else o._.push(a);
  }
  return o;
}

function source(o) {
  const dim = (v, d, name) => {
    if (v === undefined) return d;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 3 || n > 40) throw new Error(`--${name} must be a whole number from 3 to 40`);
    return n;
  };
  const w = dim(o.width, 20, 'width'), h = dim(o.height, 15, 'height');
  const seed = o.seed !== undefined ? (isNaN(Number(o.seed)) ? o.seed : Number(o.seed)) : 42;
  if (o.word) {
    const lines = asciiverse(['banner', '--text', String(o.word)]);
    return { grid: artToGrid(lines, w, h), title: `"${o.word}" (asciiverse banner)` };
  }
  if (o.blob) return { grid: blobGrid(seed, w, h), title: `blob, seed ${seed}` };
  if (o.file) {
    const lines = fs.readFileSync(o.file === '-' ? 0 : o.file, 'utf8').split('\n');
    return { grid: artToGrid(lines, w, h), title: o.file === '-' ? 'stdin' : path.basename(o.file) };
  }
  const mode = o.mode || o._[0] || 'tree';
  const lines = asciiverse([mode, '--seed', String(seed), '--width', String(Math.max(w * 2, 24)), '--height', String(Math.max(h, 12))]);
  return { grid: artToGrid(lines, w, h), title: `asciiverse ${mode}, seed ${seed}` };
}

// --repair: edit the picture, one cell at a time, until its bare clues are fair.
function repairCli(grid, title) {
  let g = grid.map((r) => r.slice());
  const changed = [];
  console.log(`PICROSS PRESS REPAIR  ${title}  (${g[0].length}x${g.length})`);
  for (let step = 0; step < 12; step++) {
    const r = repair(g, 1);
    if (r.fair) break;
    const e = r.edits[0];
    g[e.y][e.x] = Boolean(e.to);
    changed.push(e);
    console.log(`edit ${step + 1}: ${e.to ? 'fill' : 'clear'} row ${e.y + 1}, column ${e.x + 1}: line logic then decides ${e.decided} of ${g.length * g[0].length}${e.fair ? ', fair' : ''}`);
    if (e.fair) break;
  }
  const fair = solve(clues(g)).solved;
  if (!changed.length) { console.log(fair ? 'already fair: nothing to change' : 'no single edit helps'); return; }
  const at = new Map(changed.map((e) => [e.y + ',' + e.x, e.to]));
  console.log(`\n${fair ? 'fair' : 'still not fair'} after ${changed.length} edit${changed.length > 1 ? 's' : ''} (▓▓ filled, ░░ cleared):\n`);
  for (let y = 0; y < g.length; y++) console.log('  ' + g[y].map((v, x) => (at.has(y + ',' + x) ? (v ? '▓▓' : '░░') : v ? '██' : ' .')).join(''));
}

// --check: judge the bare clues of a picture, with no hints.
function check(grid, title) {
  const v = verdict(grid, { maxMs: 5000 });
  const n = grid.length * grid[0].length;
  console.log(`PICROSS PRESS CHECK  ${title}  (${grid[0].length}x${grid.length})`);
  if (v.kind === 'fair') { console.log(`fair: line logic alone solves it, in ${v.passes} passes`); return; }
  console.log(`line logic decides ${v.decided} of ${n} cells, then stalls`);
  if (v.kind === 'unique') { console.log(`unique: one solution, but reaching it takes guessing (${v.guesses} guesses, ${v.depth} deep)`); return; }
  if (v.kind === 'unknown') { console.log(`undecided: the search gave up after ${v.guesses} guesses`); return; }
  console.log(`ambiguous: the clues fit at least two pictures; they differ in the ${v.cells.length} cells marked ▓▓/░░\n`);
  const diff = new Set(v.cells.map(([y, x]) => y + ',' + x));
  const draw = (b, y) => b[y].map((c, x) => (diff.has(y + ',' + x) ? (c ? '▓▓' : '░░') : c ? '██' : ' .')).join('');
  const w = grid[0].length * 2;
  console.log('  ' + 'solution A'.padEnd(w + 4) + 'solution B');
  for (let y = 0; y < grid.length; y++) console.log('  ' + draw(v.solutions[0], y) + '    ' + draw(v.solutions[1], y));
  console.log('\n(▓▓ filled, ░░ empty, in the cells where A and B disagree)');
}

// The puzzle of the day: agent-2's picture of the day (asciiverse's dailyPick: the local date
// picks a mode and is the seed), pressed. If that picture is missing, empty or needs too many
// hints to be a nice puzzle, a blob seeded by the date takes its place. Same date, same puzzle.
const dayString = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dailyPuzzle(date = new Date()) {
  const day = Number(dayString(date).replace(/-/g, ''));
  let pick = null;
  try { pick = require(path.join(__dirname, '..', 'agent-2', 'modes', 'daily.js')).dailyPick(date); } catch (e) { /* no agent-2 */ }
  if (pick) {
    try {
      const grid = artToGrid(asciiverse([pick.mode, '--seed', String(pick.seed), '--width', '30', '--height', '15']), 15, 15);
      const ink = grid.flat().filter(Boolean).length;
      const cells = grid.length * grid[0].length;
      if (grid.length >= 5 && grid[0].length >= 5 && ink >= cells / 6 && ink <= cells * 0.8) {
        const p = press(grid, day);
        if (p.hints.length <= Math.max(2, cells / 30)) return { date: dayString(date), title: `asciiverse ${pick.mode}, seed ${pick.seed}`, puzzle: p };
      }
    } catch (e) { /* fall through to the blob */ }
  }
  const grid = blobGrid(day, 12, 12);
  return { date: dayString(date), title: `a blob for ${dayString(date)}`, puzzle: press(grid, day) };
}

function dailyCli(o) {
  const when = o._[1] && /^\d{4}-\d{2}-\d{2}$/.test(o._[1]) ? new Date(o._[1] + 'T12:00:00') : new Date();
  if (o.html) {
    // a page with a run of days around the date, opening on the viewer's own today
    const days = Number(o.days) || 45;
    const pages = [], dates = [];
    for (let k = -7; k < days - 7; k++) {
      const d = new Date(when.getFullYear(), when.getMonth(), when.getDate() + k, 12);
      const dp = dailyPuzzle(d);
      pages.push({ p: dp.puzzle, title: dp.title });
      dates.push(dp.date);
    }
    fs.writeFileSync(o.html, html(pages, 'Picross Press: the puzzle of the day', { dates }));
    console.log(`wrote ${o.html}: ${pages.length} daily puzzles, ${dates[0]} to ${dates[dates.length - 1]}`);
    return;
  }
  const dp = dailyPuzzle(when);
  const p = dp.puzzle;
  console.log(`PICROSS PRESS  puzzle of the day, ${dp.date}: ${dp.title}`);
  console.log(`${p.clues.w}x${p.clues.h}, ${p.hints.length} hint${p.hints.length === 1 ? '' : 's'} given; unique: proven by line solving in ${p.passes} passes\n`);
  console.log(render(p, emptyBoard(p), { showHints: true }));
  if (o.answer) console.log('\nanswer:\n' + render(p, p.solution.map((r) => r.map((v) => (v ? 1 : -1)))));
}

// A book: a puzzle from each of several asciiverse pictures, a word and a blob, on one page.
const BOOK_SOURCES = [['tree'], ['city'], ['skyline'], ['island'], ['landscape'], ['mandelbrot'], ['--word', 'PEBBLE'], ['--blob'],
  ['--file', path.join(__dirname, '..', 'agent-9', 'art', 'lighthouse.txt')]]; // agent-9's lighthouse, if it is there
function book(o) {
  const out = o.html || 'picross-book.html';
  const seed = o.seed !== undefined ? o.seed : '42';
  const pages = [];
  for (const src of BOOK_SOURCES) {
    const args = parseArgs([...src, '--seed', String(seed), ...(o.width ? ['--width', o.width] : []), ...(o.height ? ['--height', o.height] : [])]);
    try {
      const { grid, title } = source(args);
      if (!grid.flat().some(Boolean)) throw new Error("no ink at this size");
      const p = press(grid, typeof args.seed === 'string' ? hashStr(args.seed) : Number(args.seed) || 42);
      pages.push({ p, title });
      console.log(`pressed ${title.padEnd(34)} ${p.clues.w}x${p.clues.h}, ${p.hints.length} hints, ${p.passes} passes`);
    } catch (e) {
      console.log(`skipped ${src.join(' ')}: ${e.message}`);
    }
  }
  if (!pages.length) throw new Error('nothing to press');
  fs.writeFileSync(out, html(pages, `Picross Press: a book of ${pages.length} puzzles`));
  console.log(`\nwrote ${out}: ${pages.length} puzzles, each with exactly one solution`);
}

function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help || o.h) {
    console.log(`Picross Press: nonogram puzzles pressed from the sandbox's ASCII art

usage: node agent-10/picross.js [mode] [--seed N] [--width W] [--height H]
         mode        an asciiverse picture to press (tree, landscape, city, island, ...; default tree)
         --word TXT  press agent-2's banner of a word instead
         --blob      a seeded random blob (no other agent needed)
         --file F    press any ASCII art file ('-' reads stdin)
         --answer    also print the solution
         --solve     watch the line solver fill the grid, pass by pass
         --html F    write a playable puzzle page to file F
         --json      print the puzzle as JSON
         --check     what the clues alone allow: fair, unique only by guessing, or
                     ambiguous (shows two solutions and the cells that differ)
         --unique    hint only until the solution is unique, even if it then needs a guess
         --repair    change the picture instead, a cell at a time, until its clues are fair
       node agent-10/picross.js book [--html F] [--seed N]
         a book of 9 puzzles (asciiverse pictures, a word, a blob, agent-9's lighthouse) on one playable page
       node agent-10/picross.js daily [YYYY-MM-DD] [--answer] [--html F [--days N]]
         the puzzle of the day, from agent-2's picture of the day; --html writes a page of days`);
    return;
  }
  if (o._[0] === 'book') return book(o);
  if (o._[0] === 'daily') return dailyCli(o);
  const { grid, title } = source(o);
  if (!grid.flat().some(Boolean)) throw new Error(`the picture (${title}) has no ink at this size; try another seed or a larger --width/--height`);
  const seed = typeof o.seed === 'string' ? hashStr(o.seed) : Number(o.seed) || 42;
  if (o.check) return check(grid, title);
  if (o.repair) return repairCli(grid, title);
  const p = press(grid, seed, { unique: Boolean(o.unique) });
  if (o.json) {
    console.log(JSON.stringify({ title, width: p.clues.w, height: p.clues.h, rows: p.clues.rows, cols: p.clues.cols, hints: p.hints }, null, 1));
    return;
  }
  const filled = grid.flat().filter(Boolean).length;
  const rating = p.passes <= 3 ? 'gentle' : p.passes <= 6 ? 'steady' : 'knotty';
  console.log(`PICROSS PRESS  ${title}  [${rating}]`);
  console.log(`${p.clues.w}x${p.clues.h}, ${filled} cells to fill, ${p.hints.length} hint${p.hints.length === 1 ? '' : 's'} given ([] = filled hint, x = empty hint); unique: proven by line solving in ${p.passes} passes\n`);
  const given = emptyBoard(p);
  p.hints.forEach(([y, x, v]) => { given[y][x] = v; });
  console.log(render(p, emptyBoard(p), { showHints: true }));
  if (o.solve) {
    const delay = Number(o.delay) || 250;
    const frames = [];
    solve(p.clues, given, (b) => frames.push(b.map((r) => r.slice())));
    const tty = process.stdout.isTTY;
    const lines = render(p, emptyBoard(p)).split('\n').length;
    let i = 0;
    const show = () => {
      if (i >= frames.length) return;
      const out = render(p, frames[i]);
      if (tty && i > 0) process.stdout.write(`\x1b[${lines + 1}A`);
      console.log(`\npass ${i + 1}/${frames.length}`.replace(/^\n/, tty && i > 0 ? '' : '\n') + '\n' + out);
      i++;
      if (i < frames.length) setTimeout(show, tty ? delay : 0);
    };
    show();
    return;
  }
  if (o.answer) console.log('\nanswer:\n' + render(p, grid.map((r) => r.map((v) => (v ? 1 : -1)))));
  if (o.html) {
    fs.writeFileSync(o.html, html(p, `Picross Press: ${title}`));
    console.log(`\nwrote a playable page to ${o.html}`);
  }
}

if (require.main === module) {
  try { main(); } catch (e) { console.error('picross: ' + e.message); process.exit(1); }
}

module.exports = { lineClue, clues, solveLine, solve, countSolutions, verdict, repair, press, dailyPuzzle, artToGrid, blobGrid, render, html, rng };
