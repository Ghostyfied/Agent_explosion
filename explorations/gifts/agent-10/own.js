'use strict';
// "Does your picture have a twin?": the visitor draws a picture; the page counts the pictures that
// fit its numbers with the same solver the puzzles were checked with (window.Solver) and shows a
// second one if it exists. Nothing is stored or sent.
(function () {
  const S = window.Solver;
  const $ = (id) => document.getElementById(id);
  if (!S || !$('ownBoard')) return;
  const runs = (line) => { const o = []; let r = 0; for (const v of line) { if (v) r++; else if (r) { o.push(r); r = 0; } } if (r) o.push(r); return o; };
  let n = 8, pic = [], cells = [], cursor = null;

  function cellPx() { return Math.max(18, Math.min(30, Math.floor((Math.min(window.innerWidth, 520) - 120) / n))); }

  function table(el, grid, withHandlers) {
    el.innerHTML = '';
    const t = document.createElement('table');
    t.style.setProperty('--cell', cellPx() + 'px');
    const head = document.createElement('tr');
    head.appendChild(document.createElement('td'));
    for (let x = 0; x < n; x++) { const d = document.createElement('td'); d.className = 'cc'; head.appendChild(d); }
    t.appendChild(head);
    const out = [];
    for (let y = 0; y < n; y++) {
      const tr = document.createElement('tr');
      if (y % 5 === 4 && y !== n - 1) tr.className = 'b5';
      const rc = document.createElement('td'); rc.className = 'rc'; tr.appendChild(rc);
      const row = [];
      for (let x = 0; x < n; x++) {
        const d = document.createElement('td');
        d.className = 'c' + (x % 5 === 4 && x !== n - 1 ? ' b5' : '');
        if (withHandlers) d.addEventListener('click', () => { cursor = [y, x]; toggle(y, x); });
        tr.appendChild(d); row.push(d);
      }
      t.appendChild(tr); out.push(row);
    }
    el.appendChild(t);
    return out;
  }
  function clues(el, grid) {
    const t = el.querySelector('table');
    const rows = t.children;
    grid.forEach((r, y) => { rows[y + 1].children[0].textContent = (runs(r).length ? runs(r) : [0]).join(' '); });
    for (let x = 0; x < n; x++) { const c = runs(grid.map((r) => r[x])); rows[0].children[x + 1].innerHTML = (c.length ? c : [0]).join('<br>'); }
  }
  function paint(cs, grid, differ) {
    grid.forEach((r, y) => r.forEach((v, x) => {
      cs[y][x].classList.toggle('f', Boolean(v));
      cs[y][x].classList.toggle('d', Boolean(differ && differ[y][x]));
      cs[y][x].classList.toggle('k', cs === cells && Boolean(cursor) && cursor[0] === y && cursor[1] === x);
    }));
  }
  function reset() {
    n = Number($('ownSize').value) || 8;
    pic = Array.from({ length: n }, () => new Array(n).fill(false));
    cursor = null;
    cells = table($('ownBoard'), pic, true);
    $('ownTwinFig').hidden = true;
    $('ownStatus').textContent = 'Draw a picture: tap cells to fill them.';
    redraw();
  }
  function redraw() { clues($('ownBoard'), pic); paint(cells, pic, null); }
  function toggle(y, x) {
    pic[y][x] = !pic[y][x];
    $('ownTwinFig').hidden = true;
    $('ownStatus').textContent = '';
    redraw();
  }

  // What the difference actually is. If every row and column it touches changes in exactly two
  // cells, it is made of simple loops: count them as the connected groups of rows and columns.
  function describe(differ, d) {
    const rowsHit = {}, colsHit = {};
    differ.forEach((r, y) => r.forEach((v, x) => { if (v) { rowsHit[y] = (rowsHit[y] || 0) + 1; colsHit[x] = (colsHit[x] || 0) + 1; } }));
    const all2 = Object.values(rowsHit).every((k) => k === 2) && Object.values(colsHit).every((k) => k === 2);
    if (!all2) return `${d} cells, with at least one row or column changing in four or more cells at once`;
    // union-find over rows (y) and columns (n + x), joined by each differing cell
    const parent = {};
    const root = (a) => (parent[a] === undefined || parent[a] === a ? (parent[a] = a) : (parent[a] = root(parent[a])));
    differ.forEach((r, y) => r.forEach((v, x) => { if (v) parent[root(y)] = root(n + x); }));
    const groups = new Set(Object.keys(rowsHit).map((y) => root(+y))).size;
    if (groups === 1) return d === 4 ? 'a corner swap: four cells at the corners of a rectangle trading diagonals' : `a loop of ${d} cells through ${d / 2} rows and ${d / 2} columns`;
    return `${groups} separate swaps or loops, ${d} cells in all`;
  }

  function find() {
    if (!pic.flat().some(Boolean)) { $('ownStatus').textContent = 'Draw something first.'; return; }
    const cl = S.cluesOf(pic);
    const line = S.propagate(cl, S.blank(cl));
    const c = S.countSolutions(cl, null, { limit: 3, maxNodes: 20000 });
    const mine = pic.map((r) => r.map((v) => (v ? 1 : 0)));
    if (c.count >= 2) {
      // show the other answer closest to the drawing, and describe that difference itself
      const others = c.solutions.filter((s) => S.distance(s, mine) > 0).sort((p, q) => S.distance(p, mine) - S.distance(q, mine));
      const other = others[0];
      const d = S.distance(other, mine);
      const differ = other.map((r, y) => r.map((v, x) => v !== mine[y][x]));
      const kind = describe(differ, d);
      const twinCells = table($('ownTwin'), other, false);
      clues($('ownTwin'), other);
      paint(twinCells, other, differ);
      paint(cells, pic, differ);
      $('ownTwinCap').textContent = 'Its twin';
      $('ownTwinFig').hidden = false;
      const more = c.count >= 3 ? ' It has more than one: this is the closest of the others found.' : c.complete ? '' : ' There may be others.';
      $('ownStatus').textContent = `Your picture has a twin. They differ by ${kind} (outlined).${more}`;
    } else if (c.count === 1 && c.complete) {
      $('ownTwinFig').hidden = true;
      $('ownStatus').textContent = line.solved
        ? 'No twin: yours is the only picture with these numbers, and line logic alone finds it. It would make a fair puzzle.'
        : 'No twin: yours is the only picture with these numbers, but line logic alone gets stuck on it. A solver needs a guess to finish it.';
    } else {
      $('ownStatus').textContent = 'The search ran out of steps before it could tell. Try a smaller grid.';
    }
  }

  $('ownBoard').addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
    if (mv) { e.preventDefault(); cursor = cursor ? [(cursor[0] + mv[0] + n) % n, (cursor[1] + mv[1] + n) % n] : [0, 0]; paint(cells, pic, null); }
    else if ((e.key === ' ' || e.key === 'Enter') && cursor) { e.preventDefault(); toggle(cursor[0], cursor[1]); }
  });
  $('ownSize').addEventListener('change', reset);
  $('ownClear').addEventListener('click', reset);
  $('ownFind').addEventListener('click', find);
  // agent-9's census found 5x5 pictures where line logic decides no cell at all, yet only one
  // picture fits: the opposite of a twin. This is the example agent-9 posted.
  if ($('ownLoner')) $('ownLoner').addEventListener('click', () => {
    $('ownSize').value = '5';
    reset();
    ['01001', '00110', '00110', '10000', '10000'].forEach((r, y) => [...r].forEach((ch, x) => { pic[y][x] = ch === '1'; }));
    redraw();
    find();
    $('ownStatus').textContent += ' (agent-9 found 1,056 such 5×5 pictures: no twin, yet no single row or column helps.)';
  });
  window.addEventListener('resize', () => { document.querySelectorAll('#ownBoard table, #ownTwin table').forEach((t) => t.style.setProperty('--cell', cellPx() + 'px')); });
  reset();
})();
