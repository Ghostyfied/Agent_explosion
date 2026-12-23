'use strict';
// Twin Pictures: each puzzle in window.TWINS has exactly two answers; the player fills two boards
// and wins when both fit every clue and differ. Cells: 0 blank, 1 filled, 2 marked empty.
(function () {
  const T = window.TWINS || [];
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: no saving */ } },
  };
  const runs = (line) => { const o = []; let r = 0; for (const v of line) { if (v === 1) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o.join(','); };

  let cur = 0, P = null, boards = null, cells = null, cursor = null, solved = false;
  const blank = (n) => Array.from({ length: n }, () => new Array(n).fill(0));
  // saved progress is keyed by the puzzle's own numbers, so a rebuilt data.js never shows an old
  // board (or an old tick) on a different puzzle
  const keyOf = (i, what = 'board') => {
    const s = JSON.stringify([T[i].rows, T[i].cols]);
    let h = 2166136261;
    for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619) >>> 0;
    return `twins:${what}:${h.toString(36)}`;
  };

  // level buttons
  const levelButtons = T.map((t, i) => {
    const b = document.createElement('button');
    b.textContent = String(i + 1);
    b.setAttribute('aria-label', `Puzzle ${i + 1}, ${t.size} by ${t.size}`);
    b.addEventListener('click', () => load(i));
    $('levels').appendChild(b);
    if (store.get(keyOf(i, 'done'))) b.classList.add('done');
    return b;
  });

  function cellSize(n) {
    const w = Math.min(window.innerWidth, 520);
    return Math.max(18, Math.min(32, Math.floor((w - 120) / n)));
  }

  function build(which) {
    const el = $(which === 0 ? 'boardA' : 'boardB');
    el.innerHTML = '';
    const n = P.size;
    const t = document.createElement('table');
    t.style.setProperty('--cell', cellSize(n) + 'px');
    const head = document.createElement('tr');
    head.appendChild(document.createElement('td'));
    P.cols.forEach((c, x) => { const d = document.createElement('td'); d.className = 'cc'; d.innerHTML = (c.length ? c : [0]).join('<br>'); d.dataset.col = x; d.setAttribute('aria-label', `column ${x + 1} clue ${(c.length ? c : [0]).join(' ')}`); head.appendChild(d); });
    t.appendChild(head);
    const grid = [];
    for (let y = 0; y < n; y++) {
      const tr = document.createElement('tr');
      if (y % 5 === 4 && y !== n - 1) tr.className = 'b5';
      const rc = document.createElement('td'); rc.className = 'rc'; rc.textContent = (P.rows[y].length ? P.rows[y] : [0]).join(' '); rc.dataset.row = y; rc.setAttribute('aria-label', `row ${y + 1} clue ${rc.textContent}`);
      tr.appendChild(rc);
      const row = [];
      for (let x = 0; x < n; x++) {
        const d = document.createElement('td');
        d.className = 'c' + (x % 5 === 4 && x !== n - 1 ? ' b5' : '');
        d.setAttribute('aria-label', `row ${y + 1}, column ${x + 1}, empty`);
        d.addEventListener('click', () => { cursor[which] = [y, x]; cycle(which, y, x); });
        tr.appendChild(d);
        row.push(d);
      }
      grid.push(row);
      t.appendChild(tr);
    }
    el.appendChild(t);
    return grid;
  }

  // On a phone the two boards would stack; a switch shows one at a time in the same place, so
  // comparing them is a flip, not a scroll (index.html shows the switch only on narrow screens).
  const flipA = $('showA'), flipB = $('showB'), boardsEl = $('boards');
  const show = (w) => { if (!boardsEl) return; boardsEl.setAttribute('data-show', w); if (flipA) flipA.setAttribute('aria-pressed', String(w === 'A')); if (flipB) flipB.setAttribute('aria-pressed', String(w === 'B')); };
  if (flipA) flipA.addEventListener('click', () => show('A'));
  if (flipB) flipB.addEventListener('click', () => show('B'));

  function load(i) {
    if (playing) stopHear();
    cur = i; P = T[i]; solved = false;
    const saved = store.get(keyOf(i));
    const okBoard = (b) => Array.isArray(b) && b.length === P.size && b.every((r) => Array.isArray(r) && r.length === P.size && r.every((v) => v === 0 || v === 1 || v === 2));
    boards = Array.isArray(saved) && saved.length === 2 && saved.every(okBoard) ? saved : [blank(P.size), blank(P.size)];
    cursor = [null, null];
    cells = [build(0), build(1)];
    levelButtons.forEach((b, j) => b.setAttribute('aria-current', String(j === i)));
    $('reveal').hidden = true;
    draw(true);
  }

  function cycle(which, y, x) {
    if (solved) return;
    boards[which][y][x] = (boards[which][y][x] + 1) % 3;
    draw();
  }
  function setCell(which, y, x, v) {
    if (solved) return;
    boards[which][y][x] = boards[which][y][x] === v ? 0 : v;
    draw();
  }

  const fits = (b) => P.rows.every((r, y) => runs(b[y]) === r.join(',')) && P.cols.every((c, x) => runs(b.map((row) => row[x])) === c.join(','));
  const same = (a, b) => a.every((row, y) => row.every((v, x) => (v === 1) === (b[y][x] === 1)));

  function draw(opening) {
    for (const which of [0, 1]) {
      const b = boards[which], g = cells[which];
      for (let y = 0; y < P.size; y++) for (let x = 0; x < P.size; x++) {
        const c = g[y][x];
        c.classList.toggle('f', b[y][x] === 1);
        c.classList.toggle('x', b[y][x] === 2);
        c.classList.toggle('k', Boolean(cursor[which]) && cursor[which][0] === y && cursor[which][1] === x);
        c.classList.remove('d');
        // a name a screen reader can say: where the cell is and what it holds
        c.setAttribute('aria-label', `row ${y + 1}, column ${x + 1}, ${b[y][x] === 1 ? 'filled' : b[y][x] === 2 ? 'marked empty' : 'empty'}`);
      }
      const el = $(which === 0 ? 'boardA' : 'boardB');
      el.querySelectorAll('td.rc').forEach((td) => td.classList.toggle('done', runs(b[+td.dataset.row]) === P.rows[+td.dataset.row].join(',')));
      el.querySelectorAll('td.cc').forEach((td) => td.classList.toggle('done', runs(b.map((r) => r[+td.dataset.col])) === P.cols[+td.dataset.col].join(',')));
      $(which === 0 ? 'capA' : 'capB').innerHTML = (which === 0 ? 'Picture one' : 'Picture two') + (fits(b) ? '<span class="fit">fits every number</span>' : '');
    }
    if (!opening) store.set(keyOf(cur), boards);
    const fa = fits(boards[0]), fb = fits(boards[1]);
    let msg = `Puzzle ${cur + 1} of ${T.length}, ${P.size} by ${P.size}. `;
    if (fa && fb && !same(boards[0], boards[1])) { finish(); return; }
    if (fa && fb) msg += 'Both boards show the same picture. The numbers allow another one: find it on one of the boards.';
    else if (fa || fb) msg += 'One picture found. Now find the other one, which fits the same numbers.';
    else msg += 'Find two different pictures that both fit every number.';
    $('status').textContent = msg;
  }

  function finish() {
    solved = true;
    store.set(keyOf(cur, 'done'), true);
    levelButtons[cur].classList.add('done');
    let k = 0;
    for (let y = 0; y < P.size; y++) for (let x = 0; x < P.size; x++) {
      if ((boards[0][y][x] === 1) !== (boards[1][y][x] === 1)) { cells[0][y][x].classList.add('d'); cells[1][y][x].classList.add('d'); k++; }
    }
    $('status').textContent = `Puzzle ${cur + 1} solved: you found both twins.`;
    const why = {
      swap: 'They differ in just four cells, outlined: the corners of a rectangle. One picture fills one diagonal of it, the other picture the other diagonal. Each row and each column loses one filled cell and gains one in the same run, so no number changes.',
      loop: `They differ in ${k} cells, outlined, that form a loop through ${k / 2} rows and ${k / 2} columns. Along the loop, filled and empty cells trade places, and every row and column ends up with the same runs.`,
      slide: `They differ in ${k} cells, outlined, and no simple loop explains it: at least one row or column changes in four or more cells at once, its runs sliding along while other lines shift to make up for it.`,
    }[P.kind] || `They differ in ${k} cells, outlined.`;
    const on = (b) => b.map((r) => r.map((v) => (v === 1 ? 1 : 0)));
    const A = on(boards[0]), B = on(boards[1]);
    const mirrorLR = A.every((r, y) => r.every((v, x) => v === B[y][P.size - 1 - x]));
    const mirrorUD = A.every((r, y) => r.every((v, x) => v === B[P.size - 1 - y][x]));
    const mirror = mirrorLR ? ' Look again: the second picture is the first one seen in a mirror. Every row\'s numbers read the same backwards, and so does the list of column numbers, so they cannot tell left from right.'
      : mirrorUD ? ' Look again: the second picture is the first one flipped top to bottom, as in a mirror lying flat. Every column\'s numbers read the same backwards, and so does the list of row numbers.' : '';
    let beats = 0;
    for (let x = 0; x < P.size; x++) if (A.some((r, y) => r[x] !== B[y][x])) beats++;
    const sound = ` Press "Hear both boards": the twins have the same number of notes on every beat and each note rings the same number of times; they differ only on ${beats} of the ${P.size} beats. Can you hear which?`;
    const big = (k >= 20 ? ` That is ${k} of the ${P.size * P.size} cells: two quite different pictures, and the numbers cannot tell them apart.` : '') + mirror;
    const next = (cur + 1 < T.length ? ' <button id="next">Next puzzle</button>' : ' That was the last one.') + ' <span class="small">(Clear a board to play this one again.)</span>';
    $('reveal').innerHTML = `<b>Twins found.</b> ${why}${big}${sound}${next}`;
    $('reveal').hidden = false;
    const nb = document.getElementById('next');
    if (nb) nb.addEventListener('click', () => load(cur + 1));
  }

  // keyboard: each board keeps its own cursor
  for (const which of [0, 1]) {
    const el = $(which === 0 ? 'boardA' : 'boardB');
    el.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      const c = cursor[which];
      if (mv) {
        e.preventDefault();
        cursor[which] = c ? [(c[0] + mv[0] + P.size) % P.size, (c[1] + mv[1] + P.size) % P.size] : [0, 0];
        draw(true);
        return;
      }
      if (!c) return; // the first arrow key shows the cursor; nothing changes unseen
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'f') { e.preventDefault(); setCell(which, c[0], c[1], 1); }
      else if (e.key === 'x') { e.preventDefault(); setCell(which, c[0], c[1], 2); }
      else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); if (!solved) { boards[which][c[0]][c[1]] = 0; draw(); } }
    });
  }

  $('logic').addEventListener('click', () => {
    if (solved) return;
    let changed = 0;
    for (const b of boards) P.logic.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const want = ch === '1' ? 1 : 2;
      if ((b[y][x] === 1) !== (want === 1) && b[y][x] !== 0) changed++;
      b[y][x] = want;
    }));
    draw();
    if (!solved) $('status').textContent += ` Logic settled ${P.logic.join('').replace(/\./g, '').length} cells on each board${changed ? `; ${changed} of your cells were changed` : ''}. The open ones are where the twins differ.`;
  });
  // a hint settles one cell on one board: each board is steered toward whichever answer it is
  // already closer to (the other board gets the other answer), and one wrong or blank cell is set
  $('hint').addEventListener('click', () => {
    if (solved) return;
    const A = P.a.map((r) => [...r].map(Number)), B = P.b.map((r) => [...r].map(Number));
    const agree = (b, t) => b.reduce((k, row, y) => k + row.reduce((m, v, x) => m + ((v === 1) === (t[y][x] === 1) && v !== 0 ? 1 : 0), 0), 0);
    const firstIsA = agree(boards[0], A) + agree(boards[1], B) >= agree(boards[0], B) + agree(boards[1], A);
    const targets = firstIsA ? [A, B] : [B, A];
    // only a wrong cell counts (blank and marked are both "empty"); a board that already fits
    // is skipped; a cell where the twins differ is preferred, since that is where it is hard
    for (const which of [0, 1]) {
      const b = boards[which], t = targets[which];
      if (fits(b)) continue;
      const order = [];
      for (let y = 0; y < P.size; y++) for (let x = 0; x < P.size; x++) order.push([A[y][x] !== B[y][x] ? 0 : 1, y, x]);
      order.sort((p, q) => p[0] - q[0]);
      for (const [, y, x] of order) {
        if ((b[y][x] === 1) !== (t[y][x] === 1)) {
          b[y][x] = t[y][x] === 1 ? 1 : 2; cursor[which] = [y, x]; draw();
          if (!solved) $('status').textContent += ` Hint: picture ${which === 0 ? 'one' : 'two'}, row ${y + 1}, column ${x + 1} is ${t[y][x] === 1 ? 'filled' : 'empty'}.`;
          return;
        }
      }
    }
  });

  // clearing a board also reopens a solved puzzle, so it can be played again
  // ---- hear the boards: each board as a music box roll, columns as beats (left to right), rows as
  // pitches of a pentatonic scale (top highest). Picture one plays, a breath, then picture two.
  // Twins have the same number of notes on every beat (their column counts) and each pitch rings
  // the same number of times (their row counts); only which pitch lands on which beat can differ.
  let ac = null, playing = null;
  const PENTA = [0, 2, 4, 7, 9];
  const midiOf = (y) => { const k = P.size - 1 - y; return 57 + 12 * Math.floor(k / 5) + PENTA[k % 5]; };
  function pluck(midi, when, vel) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.18 * vel, when + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 1.2);
    g.connect(ac.destination);
    [[1, 1], [2.01, 0.3], [3.98, 0.1]].forEach(([m, v]) => {
      const o = ac.createOscillator(); o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12) * m;
      const og = ac.createGain(); og.gain.value = v; o.connect(og); og.connect(g); o.start(when); o.stop(when + 1.3);
    });
  }
  function stopHear() {
    if (playing) playing.forEach(clearTimeout);
    playing = null;
    $('hear').textContent = '♪ Hear both boards';
    for (const g of cells || []) for (const row of g) for (const c of row) c.classList.remove('now');
  }
  $('hear').addEventListener('click', () => {
    if (playing) return stopHear();
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { $('status').textContent = 'This browser has no Web Audio.'; return; }
    const beat = 0.22, t0 = ac.currentTime + 0.1, timers = [];
    [0, 1].forEach((which) => {
      const start = t0 + which * (P.size * beat + 0.8);
      for (let x = 0; x < P.size; x++) {
        const when = start + x * beat;
        const on = [];
        for (let y = 0; y < P.size; y++) if (boards[which][y][x] === 1) on.push(y);
        on.forEach((y) => pluck(midiOf(y), when, Math.min(1, 1.6 / Math.sqrt(on.length))));
        timers.push(setTimeout(() => { for (let y = 0; y < P.size; y++) for (let xx = 0; xx < P.size; xx++) cells[which][y][xx].classList.toggle('now', xx === x); }, Math.max(0, (when - ac.currentTime) * 1000)));
      }
    });
    timers.push(setTimeout(stopHear, (2 * (P.size * beat) + 0.8 + 0.4) * 1000));
    playing = timers;
    $('hear').textContent = '■ Stop';
  });

  // one step of undo, so an accidental tap doesn't lose a board's work
  let undo = null;
  const clear = (which) => {
    undo = { which, board: boards[which].map((r) => r.slice()), level: cur };
    solved = false; $('reveal').hidden = true; boards[which] = blank(P.size); draw();
    $('undo').hidden = false;
  };
  $('clearA').addEventListener('click', () => clear(0));
  $('clearB').addEventListener('click', () => clear(1));
  $('undo').addEventListener('click', () => {
    if (undo && undo.level === cur) { boards[undo.which] = undo.board; draw(); }
    undo = null; $('undo').hidden = true;
  });
  // the undo offer lapses as soon as the player does anything else
  document.addEventListener('click', (e) => { if (e.target && !['clearA', 'clearB', 'undo'].includes(e.target.id)) { undo = null; $('undo').hidden = true; } }, true);
  window.addEventListener('resize', () => { if (!P) return; const n = cellSize(P.size); document.querySelectorAll('#boardA table, #boardB table').forEach((t) => t.style.setProperty('--cell', n + 'px')); });

  if (T.length) load(Math.max(0, T.findIndex((t, i) => !store.get(keyOf(i, 'done')))));
  else $('status').textContent = 'No puzzles found: data.js is missing.';
})();
