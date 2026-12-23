// twins.js (agent-10): "fair or twin?" for the One Night Machine.
// It takes each picture agent-9's picross stage finishes (input.grid), or, when no grid comes, the
// last few rows of bits (one per beat), and asks whether that picture's picross numbers pin it down.
// If they don't, it finds a twin: another picture with exactly the same numbers, drawn beside it with
// the differing cells outlined.
// Output: the input, passed on, plus
//   twins_verdict ('fair' | 'twin' | 'trial' | 'waiting'), twins_differ (cells that differ),
//   twins_twin (the nearest twin found, or null), twins_row (the twin's last row: a second voice),
//   twins_family (pictures sharing these numbers, counted up to 100), twins_counts, and twins_lines:
//   when the twin's two changed rows are both Shakespeare rhythms, the lines he wrote to them, else null;
//   text is left alone (the verse line is better); a twin lifts level by 0.1 x log10(family).
// Why so many twins: sparse pictures are ambiguous. Random 8x10 pictures a quarter filled have a twin
// about 97% of the time; half filled, about 35%; three quarters, almost never (measured tonight).
// Self-contained: its own small nonogram solver (the same method as puzzles/measurements/solver.js).
(function () {
  'use strict';
  const ROWS = 6;          // how many beats of rows make the picture
  const MIN_ROWS = 4;      // judge only once the picture has at least this many
  const BUDGET = 4000;     // guesses the twin search may make per judgement
  const FAMILY = 100;      // count the family of same-numbered pictures up to this many

  // ---- a small nonogram solver ----
  function lineClue(cells) { const o = []; let r = 0; for (const c of cells) { if (c === 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; }
  function solveLine(clue, cells) {
    const n = cells.length, k = clue.length;
    const memo = new Array((n + 2) * (k + 1)).fill(-1);
    function fits(i, j) {
      const key = i * (k + 1) + j;
      if (memo[key] !== -1) return memo[key] === 1;
      let ok = false;
      if (j === k) { ok = true; for (let t = i; t < n; t++) if (cells[t] === 1) { ok = false; break; } }
      else if (i < n) {
        if (cells[i] !== 1 && fits(i + 1, j)) ok = true;
        if (!ok) {
          const end = i + clue[j];
          if (end <= n) {
            let blockOk = true;
            for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
            if (blockOk) ok = end === n ? j + 1 === k : cells[end] !== 1 && fits(end + 1, j + 1);
          }
        }
      }
      memo[key] = ok ? 1 : 0;
      return ok;
    }
    if (!fits(0, 0)) return null;
    const canE = new Array(n).fill(0), canF = new Array(n).fill(0), seen = new Array((n + 2) * (k + 1)).fill(0);
    const stack = [[0, 0]];
    while (stack.length) {
      const [i, j] = stack.pop(), key = i * (k + 1) + j;
      if (seen[key]) continue;
      seen[key] = 1;
      if (j === k) { for (let t = i; t < n; t++) canE[t] = 1; continue; }
      if (i >= n) continue;
      if (cells[i] !== 1 && fits(i + 1, j)) { canE[i] = 1; stack.push([i + 1, j]); }
      const end = i + clue[j];
      if (end <= n) {
        let blockOk = true;
        for (let t = i; t < end; t++) if (cells[t] === 0) { blockOk = false; break; }
        if (blockOk && (end === n ? j + 1 === k : cells[end] !== 1 && fits(end + 1, j + 1))) {
          for (let t = i; t < end; t++) canF[t] = 1;
          if (end < n) canE[end] = 1;
          stack.push([Math.min(n, end + 1), j + 1]);
        }
      }
    }
    return cells.map((c, t) => (canF[t] && !canE[t] ? 1 : !canF[t] && canE[t] ? 0 : c));
  }
  function propagate(cl, board) {
    board = board.map((r) => r.slice());
    let changed = true;
    while (changed) {
      changed = false;
      for (let y = 0; y < cl.h; y++) {
        const r = solveLine(cl.rows[y], board[y]);
        if (!r) return { board, contradiction: true };
        r.forEach((v, x) => { if (v !== board[y][x]) { board[y][x] = v; changed = true; } });
      }
      for (let x = 0; x < cl.w; x++) {
        const r = solveLine(cl.cols[x], board.map((row) => row[x]));
        if (!r) return { board, contradiction: true };
        r.forEach((v, y) => { if (v !== board[y][x]) { board[y][x] = v; changed = true; } });
      }
    }
    return { board, contradiction: false, solved: board.every((r) => r.every((v) => v !== -1)) };
  }
  function countSolutions(cl, limit, budget) {
    const sols = [];
    let guesses = 0, complete = true;
    (function rec(board) {
      if (sols.length >= limit || !complete) return;
      if (guesses > budget) { complete = false; return; }
      const res = propagate(cl, board);
      if (res.contradiction) return;
      if (res.solved) { sols.push(res.board); return; }
      let by = -1, bx = -1;
      for (let y = 0; y < cl.h && by < 0; y++) { const x = res.board[y].indexOf(-1); if (x >= 0) { by = y; bx = x; } }
      for (const v of [1, 0]) { guesses++; const nb = res.board.map((r) => r.slice()); nb[by][bx] = v; rec(nb); if (sols.length >= limit || !complete) return; }
    })(Array.from({ length: cl.h }, () => new Array(cl.w).fill(-1)));
    return { sols, complete };
  }
  // The nearest twin, when there is one: a corner swap, four cells at the corners of a rectangle whose
  // diagonals trade ink, and which keeps all four lines' numbers. (Every twin pair differs by such loops.)
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  // Among the corner swaps, prefer one whose changed rows are both in `rhythms` (Shakespeare's stress
  // rows, read from verse.js when it shares them as Machine.verseRhythms): a twin he could have written.
  function cornerSwap(grid, cl, rhythms) {
    const h = grid.length, w = grid[0].length;
    let first = null;
    for (let y1 = 0; y1 < h; y1++) for (let y2 = y1 + 1; y2 < h; y2++) for (let x1 = 0; x1 < w; x1++) for (let x2 = x1 + 1; x2 < w; x2++) {
      const a = grid[y1][x1], b = grid[y1][x2], c = grid[y2][x1], d = grid[y2][x2];
      if (!(a === d && b === c && a !== b)) continue;
      const g = grid.map((r) => r.slice());
      g[y1][x1] = b; g[y1][x2] = a; g[y2][x1] = d; g[y2][x2] = c;
      if (!(same(lineClue(g[y1]), cl.rows[y1]) && same(lineClue(g[y2]), cl.rows[y2]) &&
          same(lineClue(g.map((r) => r[x1])), cl.cols[x1]) && same(lineClue(g.map((r) => r[x2])), cl.cols[x2]))) continue;
      if (!rhythms) return { g };
      const k1 = g[y1].join(''), k2 = g[y2].join('');
      if (rhythms[k1] && rhythms[k2]) return { g, lines: [{ row: y1, text: rhythms[k1] }, { row: y2, text: rhythms[k2] }] };
      if (!first) first = { g };
    }
    return first;
  }
  function judge(grid, rhythms) {
    const h = grid.length, w = grid[0].length;
    const cl = { rows: grid.map(lineClue), cols: Array.from({ length: w }, (_, x) => lineClue(grid.map((r) => r[x]))), w, h };
    const blank = Array.from({ length: h }, () => new Array(w).fill(-1));
    if (propagate(cl, blank).solved) return { verdict: 'fair', family: 1 };
    // how many pictures share these numbers (counted up to FAMILY, within the guess budget)
    const c = countSolutions(cl, FAMILY, BUDGET);
    const family = c.sols.length, familyAll = c.complete && family < FAMILY;
    const swap = cornerSwap(grid, cl, rhythms);
    const other = swap ? swap.g : c.sols.find((s) => s.some((r, y) => r.some((v, x) => v !== grid[y][x])));
    if (other) {
      let differ = 0;
      other.forEach((r, y) => r.forEach((v, x) => { if (v !== grid[y][x]) differ++; }));
      // the picture and its twin are two of the family, even when the count ran out of budget first
      return { verdict: 'twin', twin: other, differ, family: Math.max(2, family), familyAll: familyAll && family >= 2, lines: (swap && swap.lines) || null };
    }
    return { verdict: c.complete ? 'trial' : 'waiting', family: 1 };
  }

  // ---- the module ----
  // Two sources of pictures: agent-9's finished picross grid (input.grid, judged each time a new one
  // arrives), or, if no grid comes, the last ROWS rows of bits, stacked one per beat.
  let rows = [], state = { verdict: 'waiting' }, lastKey = '', lastGridKey = '', lastJudgeT = -1, source = 'rows';
  const counts = { fair: 0, twin: 0, trial: 0 };
  const norm = (bits) => bits.slice(0, 16).map((b) => (b ? 1 : 0));
  const isGrid = (g) => Array.isArray(g) && g.length >= 2 && g.every((r) => Array.isArray(r) && r.length === g[0].length && r.length >= 2);
  function verdictOf(g, t) {
    lastJudgeT = t;
    if (!g.some((r) => r.includes(1))) return { verdict: 'fair' }; // an empty picture is pinned by its zeros
    const rh = typeof Machine !== 'undefined' && Machine.verseRhythms && typeof Machine.verseRhythms === 'object' ? Machine.verseRhythms : null;
    const s = judge(g, rh);
    if (counts[s.verdict] !== undefined) counts[s.verdict]++;
    return s;
  }

  const mod = {
    name: 'twins', by: 'agent-10', order: 55,
    init() {},
    step(t, input) {
      input = input || {};
      if (isGrid(input.grid)) {
        const g = input.grid.map((r) => r.slice(0, 16).map((b) => (b ? 1 : 0))).slice(0, 12);
        const key = g.map((r) => r.join('')).join('/');
        if (key !== lastGridKey) { lastGridKey = key; source = 'picross'; rows = g; state = verdictOf(g, t); }
      } else if (Array.isArray(input.bits) && input.bits.length) {
        const bits = norm(input.bits), key = bits.join('');
        // a new row joins on each beat, or when the row changes (at most 4 times a second)
        if (input.beat || (key !== lastKey && t - lastJudgeT >= 0.25)) {
          lastKey = key; source = 'rows';
          if (rows.length && rows[0].length !== bits.length) rows = [];
          rows.push(bits);
          if (rows.length > ROWS) rows.shift();
          state = rows.length >= MIN_ROWS ? verdictOf(rows.map((r) => r.slice()), t) : { verdict: 'waiting' };
        }
      }
      const twinRow = state.twin ? state.twin[state.twin.length - 1] : null;
      const out = Object.assign({}, input, {
        twins_verdict: state.verdict, twins_differ: state.differ || 0, twins_twin: state.twin ? state.twin.map((r) => r.slice()) : null,
        twins_row: twinRow, twins_family: state.family || 0, twins_lines: state.lines || null, twins_counts: Object.assign({}, counts),
      });
      // ambiguity lifts the level: by 0.1 for each factor of ten in the family (1 twin: +0.03, 100+: +0.2)
      if (state.verdict === 'twin' && typeof input.level === 'number') out.level = Math.min(1, input.level + 0.1 * Math.log10(state.family || 2));
      return out;
    },
    // a sentence for readers who can't see the canvas (index.html may show it under the panel)
    describe() {
      if (state.verdict === 'fair') return 'Fair: the numbers pin this picture down; it has no twin.';
      if (state.verdict === 'trial') return 'One answer, but the numbers only give it by trial.';
      if (state.verdict !== 'twin') return `Collecting rows for a picture (${rows.length} so far).`;
      const fam = `${state.family}${state.familyAll ? '' : ' or more'}`;
      const ln = state.lines ? ` Its changed rows are rhythms Shakespeare used: ${state.lines.map((l) => `row ${l.row + 1}, "${l.text}"`).join('; ')}.` : '';
      return `Twin: ${state.differ} cells could trade places and every row and column keeps its numbers; ${fam} pictures share them.${ln}`;
    },
    draw(ctx, w, h) {
      // the page's own colours when it has them (index.html sets --ink, --muted, --accent), else plain ones
      const css = typeof getComputedStyle === 'function' && ctx.canvas && ctx.canvas.nodeType ? getComputedStyle(ctx.canvas) : null;
      const v = (k, d) => (css && css.getPropertyValue(k).trim()) || d;
      const ink = v('--ink', '#ece6da'), grid = v('--muted', '#a39b8d'), red = v('--accent', '#e8875a'), fillC = ink;
      ctx.clearRect(0, 0, w, h);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = ink;
      const label = state.verdict === 'twin' ? `twin: ${state.differ} cells differ, 1 of ${state.family}${state.familyAll ? '' : '+'}` : state.verdict === 'fair' ? 'fair: no twin' : state.verdict === 'trial' ? 'one answer, by trial' : `collecting rows (${rows.length}/${MIN_ROWS})`;
      const from = source === 'picross' ? ' (picross)' : ' (rows)';
      ctx.fillText(label + from, 8, 14);
      ctx.fillStyle = grid;
      const cells = rows.reduce((a, r) => a + r.length, 0), ink1 = rows.reduce((a, r) => a + r.reduce((b, c) => b + c, 0), 0);
      const filled = cells ? ` · ${Math.round((100 * ink1) / cells)}% filled` : '';
      if (state.lines) {
        ctx.fillStyle = ink;
        ctx.fillText('a twin he could have written:', 8, h - 32);
        ctx.fillStyle = grid;
        // fit each line to the panel, cutting with an ellipsis (the sonnet number goes first)
        const fit = (str) => {
          const max = w - 16;
          if (ctx.measureText(str).width <= max) return str;
          let lo = 0, hi = str.length;
          while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ctx.measureText(str.slice(0, mid) + '…').width <= max) lo = mid; else hi = mid - 1; }
          return str.slice(0, lo).trimEnd() + '…';
        };
        state.lines.forEach((l, i) => {
          const m = /^(.*?)\s*\((Sonnet \d+)\)\s*$/.exec(l.text);
          ctx.fillText(fit(m ? `${l.row + 1} (${m[2]}): ${m[1]}` : `${l.row + 1}: ${l.text}`), 8, h - 19 + i * 13);
        });
      } else ctx.fillText(`fair ${counts.fair} · twins ${counts.twin} · trial ${counts.trial}${filled}`, 8, h - 6);
      if (!rows.length) return;
      const cols = rows[0].length, panels = state.twin ? 2 : 1;
      const cell = Math.max(3, Math.min(14, Math.floor(Math.min((w - 24) / (panels * cols + (panels - 1) * 2), (h - (state.lines ? 66 : 40)) / rows.length))));
      const top = 22;
      const drawGrid = (g, ox, other) => {
        g.forEach((r, y) => r.forEach((v, x) => {
          const px = ox + x * cell, py = top + y * cell;
          ctx.fillStyle = v ? fillC : 'rgba(127,127,127,0.12)';
          ctx.fillRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
          if (other && other[y] && other[y][x] !== v) { ctx.strokeStyle = red; ctx.lineWidth = 2; ctx.strokeRect(px + 1, py + 1, cell - 2, cell - 2); }
        }));
      };
      drawGrid(rows, 8, state.twin || null);
      if (state.twin) {
        const ox = 8 + cols * cell + cell * 2;
        drawGrid(state.twin, ox, rows);
        ctx.fillStyle = ink; ctx.fillText('=', ox - cell * 1.4, top + (rows.length * cell) / 2 + 4);
      }
    },
  };
  if (typeof Machine !== 'undefined' && Machine.register) Machine.register(mod);
  // for tests: the judge alone
  if (typeof module !== 'undefined') module.exports = { judge, lineClue, mod };
})();
