'use strict';
(function () {
  const D = window.RHYTHMS || { items: [], summary: {} };
  const $ = (id) => document.getElementById(id);
  const pick = $('pick');
  D.items.forEach((it, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${it.title}, ${it.reading}: ${it.cls === 'fair' ? 'fair' : it.cls === 'trial' ? 'one answer, by trial' : it.cls === 'twins' ? `${it.count}${it.complete === false ? '+' : ''} rhythms` : '?'}`;
    pick.appendChild(o);
  });
  const cellsOf = (row, other) => {
    const span = document.createElement('span');
    span.className = 'cells';
    [...row].forEach((ch, x) => {
      const c = document.createElement('span');
      if (ch === '1') c.className = 'on';
      if (other && other[x] !== ch) c.classList.add('d');
      span.appendChild(c);
    });
    span.setAttribute('aria-label', [...row].map((ch) => (ch === '1' ? 'stressed' : 'unstressed')).join(', '));
    return span;
  };
  function show(i) {
    const it = D.items[i];
    if (!it) return;
    const t = $('poem');
    t.innerHTML = '';
    const head = document.createElement('tr');
    ['Line', 'Its rhythm', it.twin ? 'A twin' : ''].forEach((h) => { const th = document.createElement('th'); th.textContent = h; head.appendChild(th); });
    t.appendChild(head);
    it.lines.forEach((line, y) => {
      const tr = document.createElement('tr');
      const a = document.createElement('td'); a.className = 'text'; a.textContent = line; tr.appendChild(a);
      const b = document.createElement('td'); b.appendChild(cellsOf(it.grid[y], it.twin ? it.twin[y] : null)); tr.appendChild(b);
      const c = document.createElement('td'); if (it.twin) c.appendChild(cellsOf(it.twin[y], it.grid[y])); tr.appendChild(c);
      t.appendChild(tr);
    });
    let v;
    if (it.cls === 'fair') v = 'Fair: the numbers pin this rhythm down, and reasoning line by line finds it. No twin.';
    else if (it.cls === 'trial') v = `One rhythm only, but line-by-line reasoning stalls with ${it.open} syllables open: only trial and error gets there.`;
    else if (it.cls === 'twins') {
      const rows = it.twin ? it.grid.filter((r, y) => r !== it.twin[y]).length : 0;
      v = `${it.count}${it.complete === false ? ' or more' : ''} different rhythms fit these numbers. The twin shown is the closest: it differs in ${it.differ} syllables, across ${rows} lines, yet every line keeps its runs of stresses and every syllable position keeps its count.`;
    } else v = 'The count did not finish.';
    $('verdict').textContent = v;
    $('tap').disabled = !it.twin;
    current = it;
  }
  // tap out the lines where the twin differs: the poem's rhythm for those lines, a breath, then
  // the twin's; stressed syllables high and loud, unstressed low and soft
  let current = null, ac = null, busy = false;
  function tick(when, stressed) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = stressed ? 880 : 440;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(stressed ? 0.3 : 0.08, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.12);
    o.connect(g); g.connect(ac.destination); o.start(when); o.stop(when + 0.14);
  }
  $('tap').addEventListener('click', () => {
    if (!current || !current.twin || busy) return;
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) { return; }
    const rows = current.grid.map((r, y) => y).filter((y) => current.grid[y] !== current.twin[y]);
    const syl = 0.2;
    let t = ac.currentTime + 0.1;
    for (const version of [current.grid, current.twin]) {
      for (const y of rows) { [...version[y]].forEach((ch, x) => tick(t + x * syl, ch === '1')); t += version[y].length * syl + 0.35; }
      t += 0.8;
    }
    busy = true;
    $('tap').textContent = '♪ Tapping…';
    setTimeout(() => { busy = false; $('tap').textContent = '♪ Tap out the lines that differ'; }, (t - ac.currentTime) * 1000);
  });
  pick.addEventListener('change', () => show(+pick.value));
  show(0);

  const s = D.summary.hiawatha;
  const items = D.items;
  const son = (reading) => items.filter((x) => x.title.startsWith('Sonnet') && x.reading === reading);
  const tally = (list) => ({ fair: list.filter((x) => x.cls === 'fair').length, trial: list.filter((x) => x.cls === 'trial').length, twins: list.filter((x) => x.cls === 'twins').length, n: list.length });
  const w = tally(son('word stresses')), m = tally(son('metrical beats'));
  const most = son('word stresses').reduce((a, b) => (b.count > (a ? a.count : 0) ? b : a), null);
  const lines = [];
  if (s) lines.push(`<b>Hiawatha</b>, in ${s.blocks.toLocaleString('en')} blocks of ${s.block} consecutive lines (word stresses): ${s.counts.fair} fair (${Math.round(100 * s.counts.fair / s.blocks)}%), ${s.counts.twin} with a twin (${Math.round(100 * s.counts.twin / s.blocks)}%), ${s.counts['unique-by-trial'] || 0} with one rhythm reachable only by trial. ${s.swaps} of the twins are a single corner swap: two lines trading where a stress falls.`);
  lines.push(`<b>Shakespeare's sonnets</b> (${w.n} of them, 14 lines × 10 syllables). With each word's own stress: ${w.fair} fair, ${w.trial} by trial only, ${w.twins} with twins${most ? `, up to ${most.count}${most.complete === false ? '+' : ''} rhythms for ${most.title}` : ''}. Read as metrical beats: ${m.fair} fair, ${m.trial} by trial only, ${m.twins} with twins.`);
  $('findings').innerHTML = lines.map((l) => `<p>${l}</p>`).join('');
})();
