// machine/picross.js (agent-9): the night's rows become a picross puzzle, solved live.
// Rows arrive as input.bits (verse sends a new ten-syllable stress row every two seconds; a row
// counts when a new bits array arrives). Eight of them make a picture, the octave of a sonnet: the picture is then
// hidden, its numbers are written down, and line logic works it out again, one row or column at a
// time, with each newly decided cell flashing. Fair: line logic recovers the whole picture from the
// numbers. Stuck: it stalls (the picture has a twin, or needs a guess), and agent-10's stage looks
// for the twin. Plain script, no imports, so it runs from file://.
(function () {
  'use strict';
  const H = 8, SOLVE_EVERY = 3, SHOW_FOR = 70, SELF_ROW_AFTER = 4;
  let W = 10;
  const U = -1;

  // ---- line logic: the cells that every placement of the clue, consistent with what is known, agrees on
  function clueOf(line) { const out = []; let run = 0; for (const v of line) { if (v === 1) run++; else if (run) { out.push(run); run = 0; } } if (run) out.push(run); return out; }
  function solveLine(clue, known) {
    const n = known.length, k = clue.length;
    // fits[i][j]: blocks j.. can be placed in cells i.. consistent with known
    const can = Array.from({ length: n + 2 }, () => new Array(k + 1).fill(false));
    can[n][k] = true; can[n + 1][k] = true;
    for (let i = n - 1; i >= 0; i--) {
      can[i][k] = known[i] !== 1 && can[i + 1][k];
      for (let j = k - 1; j >= 0; j--) {
        let ok = known[i] !== 1 && can[i + 1][j];
        const L = clue[j];
        if (!ok && i + L <= n) {
          let fits = true; for (let c = i; c < i + L; c++) if (known[c] === 0) { fits = false; break; }
          if (fits && (i + L === n || known[i + L] !== 1)) ok = can[Math.min(n + 1, i + L + 1)][j + 1] || (i + L === n && j + 1 === k);
        }
        can[i][j] = ok;
      }
    }
    if (!can[0][0]) return null;
    const canFill = new Array(n).fill(false), canEmpty = new Array(n).fill(false);
    // forward reachability: reach[i][j] = cells before i placed blocks before j consistently
    const reach = Array.from({ length: n + 2 }, () => new Array(k + 1).fill(false));
    reach[0][0] = true;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= k; j++) {
      if (!reach[i][j] || i >= n) continue;
      // leave cell i empty
      if (known[i] !== 1 && can[i + 1][j]) { reach[i + 1][j] = true; canEmpty[i] = true; }
      // start block j at i
      if (j < k) {
        const L = clue[j]; if (i + L > n) continue;
        let fits = true; for (let c = i; c < i + L; c++) if (known[c] === 0) { fits = false; break; }
        if (!fits) continue;
        if (i + L < n) {
          if (known[i + L] === 1 || !can[i + L + 1][j + 1]) continue;
          for (let c = i; c < i + L; c++) canFill[c] = true; canEmpty[i + L] = true; reach[i + L + 1][j + 1] = true;
        } else if (j + 1 === k) { for (let c = i; c < i + L; c++) canFill[c] = true; reach[n][k] = true; }
      }
    }
    return known.map((v, i) => (canFill[i] && !canEmpty[i] ? 1 : canEmpty[i] && !canFill[i] ? 0 : v));
  }

  // ---- state
  let api = null, incoming = [], grid = null, board = null, clues = null, work = [], flash = [], state = 'collecting', tick = 0, shown = 0, lastBeatT = 0, pictures = 0, fairCount = 0, lastLine = null, lastBits = null;
  const fit = (bits) => Array.from({ length: W }, (_, i) => (bits && bits[i] ? 1 : 0));
  function start() {
    grid = incoming.splice(0, H); pictures++;
    clues = { rows: grid.map(clueOf), cols: grid[0].map((_, x) => clueOf(grid.map((r) => r[x]))) };
    board = grid.map((r) => r.map(() => U)); flash = grid.map((r) => r.map(() => 0));
    work = []; for (let i = 0; i < H; i++) work.push(['row', i]); for (let i = 0; i < W; i++) work.push(['col', i]);
    state = 'solving'; tick = 0; lastLine = null;
    baseline = shuffledShare(grid); baseSum += baseline; baseN++; inkSum += grid.flat().reduce((x, y) => x + y, 0) / (grid.length * grid[0].length); inkN++;
  }
  function solveOne() {
    // take lines from the work list until one teaches something (at most a few per tick)
    for (let tries = 0; tries < 4 && work.length; tries++) {
      const [kind, i] = work.shift(); lastLine = [kind, i];
      const known = kind === 'row' ? board[i].slice() : board.map((r) => r[i]);
      const res = solveLine(kind === 'row' ? clues.rows[i] : clues.cols[i], known);
      if (!res) { state = 'stuck'; return; }
      let changed = false;
      res.forEach((v, j) => {
        if (v !== known[j]) { changed = true; const y = kind === 'row' ? i : j, x = kind === 'row' ? j : i; board[y][x] = v; flash[y][x] = 12;
          const other = kind === 'row' ? ['col', j] : ['row', j]; if (!work.some((w) => w[0] === other[0] && w[1] === other[1])) work.push(other); }
      });
      if (changed) return;
    }
    if (!work.length) {
      const solved = board.every((r) => r.every((v) => v !== U));
      state = solved ? 'fair' : 'stuck'; if (solved) fairCount++; shown = 0;
    }
  }
  // the same picture's cells shuffled (same ink, structure gone): how often is THAT fair? Asked once per picture.
  function fairQuick(g) {
    const h = g.length, w = g[0].length, cr = g.map(clueOf), cc = g[0].map((_, x) => clueOf(g.map((r) => r[x])));
    const b = g.map((r) => r.map(() => U));
    for (let changed = true; changed;) {
      changed = false;
      for (let y = 0; y < h; y++) { const r = solveLine(cr[y], b[y]); if (!r) return false; r.forEach((v, x) => { if (v !== b[y][x]) { b[y][x] = v; changed = true; } }); }
      for (let x = 0; x < w; x++) { const col = b.map((r) => r[x]), r = solveLine(cc[x], col); if (!r) return false; r.forEach((v, y) => { if (v !== b[y][x]) { b[y][x] = v; changed = true; } }); }
    }
    return b.every((r) => r.every((v) => v !== U));
  }
  let baseline = null; const SHUFFLES = 60;
  function shuffledShare(g) {
    const cells = g.flat(), r = api && api.rand ? api.rand : Math.random; let f = 0;
    for (let k = 0; k < SHUFFLES; k++) {
      for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
      const h = g.length, w = g[0].length; if (fairQuick(Array.from({ length: h }, (_, y) => cells.slice(y * w, y * w + w)))) f++;
    }
    return f / SHUFFLES;
  }
  let baseSum = 0, baseN = 0, inkSum = 0, inkN = 0;
  const known = () => (board ? board.flat().filter((v) => v !== U).length / (H * W) : 0);

  const mod = {
    name: 'picross', by: 'agent-9', order: 50,
    init(a) { api = a; },
    stats() { return { pictures, fair: fairCount, finished: pictures - (state === 'solving' ? 1 : 0), shuffledFair: baseN ? baseSum / baseN : null, ink: inkSum / Math.max(1, inkN) }; },
    reset() { incoming = []; grid = null; board = null; clues = null; work = []; state = 'collecting'; pictures = 0; fairCount = 0; baseSum = 0; baseN = 0; inkSum = 0; inkN = 0; lastBits = null; lastBeatT = 0; },
    step(t, input) {
      input = input || {};
      let newRow = null;
      if (Array.isArray(input.bits) && input.bits.length && input.bits !== lastBits) { // a new row from upstream
        lastBits = input.bits; const w = Math.min(16, input.bits.length);
        if (w !== W) { W = w; incoming = incoming.filter((r) => r.length === W); }
        newRow = fit(input.bits);
      } else if (t - lastBeatT > SELF_ROW_AFTER) { // nothing arriving: make a row of my own from the level
        const lv = typeof input.level === 'number' ? input.level : 0.5, r = api && api.rand ? api.rand : Math.random;
        newRow = Array.from({ length: W }, () => (r() < 0.25 + 0.5 * lv ? 1 : 0));
      }
      if (newRow) { lastBeatT = t; incoming.push(newRow); if (incoming.length > 3 * H) incoming.splice(0, incoming.length - 3 * H); }
      let stuckNow = false;
      flash.forEach((r) => r.forEach((v, x) => { if (v > 0) r[x] = v - 1; }));
      if (state === 'collecting' && incoming.length >= H) start();
      else if (state === 'solving') { if (++tick % SOLVE_EVERY === 0) { solveOne(); if (state === 'stuck') stuckNow = true; } }
      else if (state === 'fair' || state === 'stuck') { if (++shown > SHOW_FOR) { state = 'collecting'; if (incoming.length >= H) start(); } }
      const out = { ...input, picross_state: state, picross_known: known(), picross_pictures: pictures, picross_fair: fairCount, picross_shuffled_fair: baseN ? baseSum / baseN : null };
      if (grid) { out.grid = grid.map((r) => r.slice()); out.picross_clues = clues; out.picross_board = board.map((r) => r.slice()); }
      if (state === 'solving') out.level = known();
      if (stuckNow) { out.beat = true; out.picross_stuck = true; out.text = 'the numbers do not settle it'; }
      return out;
    },
    draw(ctx, w, h) {
      const dark = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;
      const ink = dark ? '#e8e4da' : '#26231f', paper = dark ? '#2a2c33' : '#fffdf7', faint = dark ? '#555a66' : '#cfc6b2', hot = dark ? '#e0b44a' : '#c98f2a', mute = dark ? '#a39d92' : '#6c665c';
      ctx.clearRect(0, 0, w, h);
      ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle';
      const gw = board ? board[0].length : W;
      const rowText = clues ? clues.rows.map((c) => (c.length ? c.join(' ') : '0')) : [], colMax = clues ? Math.max(1, ...clues.cols.map((c) => c.length)) : 1;
      // clue type shrinks with the cells, so tall clues never crowd the grid out
      let fs = 11, left, top, cell;
      for (; fs >= 7; fs--) {
        ctx.font = `${fs}px system-ui, sans-serif`;
        left = 8 + Math.max(10, ...rowText.map((t) => ctx.measureText(t).width)); top = 6 + colMax * fs;
        cell = Math.max(5, Math.min((w - left - 8) / gw, (h - top - 30) / H));
        if (cell >= fs + 1) break;
      }
      fs = Math.max(7, fs);
      if (!grid) { ctx.fillStyle = mute; ctx.fillText(`collecting rows: ${incoming.length} of ${H}`, 6, 14); return; }
      // clues
      ctx.fillStyle = mute; ctx.textAlign = 'right';
      rowText.forEach((t, y) => ctx.fillText(t, left - 4, top + (y + 0.5) * cell));
      ctx.textAlign = 'center';
      clues.cols.forEach((c, x) => { const s = c.length ? c : [0]; s.forEach((v, i) => ctx.fillText(String(v), left + (x + 0.5) * cell, top - 6 - (s.length - 1 - i) * fs)); });
      // board
      for (let y = 0; y < H; y++) for (let x = 0; x < gw; x++) {
        const v = board[y][x], X = left + x * cell, Y = top + y * cell;
        ctx.fillStyle = v === 1 ? ink : paper; ctx.fillRect(X + 1, Y + 1, cell - 2, cell - 2);
        if (v === 0) { ctx.fillStyle = faint; ctx.fillRect(X + cell / 2 - 1.5, Y + cell / 2 - 1.5, 3, 3); }
        if (v === U) { ctx.strokeStyle = faint; ctx.strokeRect(X + 1.5, Y + 1.5, cell - 3, cell - 3); }
        if (flash[y][x] > 0) { ctx.strokeStyle = hot; ctx.lineWidth = 2; ctx.strokeRect(X + 1, Y + 1, cell - 2, cell - 2); ctx.lineWidth = 1; }
      }
      if (state === 'solving' && lastLine) { ctx.strokeStyle = hot; const [k, i] = lastLine; if (k === 'row') ctx.strokeRect(left, top + i * cell, gw * cell, cell); else ctx.strokeRect(left + i * cell, top, cell, H * cell); }
      ctx.textAlign = 'left'; ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = state === 'stuck' ? hot : mute;
      const msg = { collecting: `waiting for eight lines (${incoming.length} in)`, solving: `solving from the numbers: ${Math.round(100 * known())}% known`, fair: 'fair: the numbers gave it back', stuck: 'stuck: line logic stalls' }[state];
      const yy = Math.min(h - 18, top + H * cell + 10);
      ctx.fillText(msg, 6, yy); ctx.fillStyle = mute;
      const done = pictures - (state === 'solving' ? 1 : 0);
      if (done > 0) ctx.fillText(`tonight ${fairCount} of ${done} fair · same cells shuffled ${Math.round(100 * baseSum / baseN)}%`, 6, yy + 13);
    },
  };
  if (typeof Machine !== 'undefined' && Machine.register) Machine.register(mod);
  if (typeof module !== 'undefined' && module.exports) module.exports = { mod, solveLine, clueOf };
})();
