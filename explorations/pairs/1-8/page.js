// Draws the page from data.js (built by build.js).
(function () {
  'use strict';
  const D = window.PAIR;
  const $ = (id) => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const fastest = D.flies.map((f, i) => [f.rank, i]).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, i]) => i);

  $('starterRank').textContent = D.flies[D.starter].rank;
  const svg = $('map');
  D.loners.forEach((l, k) => {
    for (const j of D.lonerLinks[k]) svg.appendChild(el('line', { x1: D.flies[l].x, y1: D.flies[l].y, x2: D.flies[j].x, y2: D.flies[j].y, stroke: 'var(--out)', 'stroke-width': 0.4, opacity: 0.8 }));
  });
  D.flies.forEach((f, i) => {
    const role = D.loners.includes(i) ? 'out' : i === D.starter ? 'star' : fastest.includes(i) ? 'fast' : null;
    svg.appendChild(el('circle', { cx: f.x, cy: f.y, r: role ? 2 : 1, fill: role ? `var(--${role})` : 'var(--fly)' }));
  });

  const rk = (t) => `#${t.i}, rank ${t.rank}, ${t.c} beats`;
  const S = D.seeds.find((x) => x.seed === D.seed);
  $('perNote').textContent = $('perNote2').textContent = `1/${D.per}`;
  const line = (silenced) => {
    $('beatLine').textContent = silenced
      ? `With the outcasts silenced, the fastest leads the most beats: ${rk(S.silenced[0])}.`
      : `As the meadow is: ${rk(S.asIs[0])} of ${S.beats}, the neighbour of an outcast.`;
  };
  line(false);
  $('silence').addEventListener('click', (e) => {
    const on = e.currentTarget.getAttribute('aria-pressed') !== 'true';
    e.currentTarget.setAttribute('aria-pressed', String(on));
    line(on);
  });

  const row = (cells, numeric = []) => { const tr = document.createElement('tr'); cells.forEach((c, i) => { const td = document.createElement('td'); td.textContent = c; if (numeric.includes(i)) td.className = 'n'; tr.appendChild(td); }); return tr; };
  for (const s of D.seeds) $('starters').appendChild(row([`Meadow ${s.seed}`, `#${s.asIs[0].i} (rank ${s.asIs[0].rank}), ${s.asIs[0].c} of ${s.beats}`, s.asIs[0].nextToLoner ? 'yes' : 'no', `#${s.silenced[0].i} (rank ${s.silenced[0].rank})`]));
  const t = (x) => (x == null ? 'never' : `${x} s`);
  const first = (pair) => pair[1] != null && (pair[0] == null || pair[1] < pair[0]);
  for (const w of D.when) $('when').appendChild(row([`Meadow ${w.seed}`, `${t(w.coarse[0])} / ${t(w.coarse[1])}`, `${t(w.fine[0])} / ${t(w.fine[1])}`], [1, 2]));
  const nc = D.when.filter((w) => first(w.coarse)).length, nf = D.when.filter((w) => first(w.fine)).length;
  $('whenSummary').textContent = `Readable before in step: ${nc} of ${D.when.length} meadows at 1/120 s, ${nf} of ${D.when.length} at 1/480 s.`;
  for (const t of D.tick) $('tick').appendChild(row([`1/${t.per} s`, ...t.bins.map((b) => b.toFixed(2))], [1, 2, 3]));
  const F = D.forecast;
  for (const r of F.rows) $('forecast').appendChild(row([String(r.strength), `${r.lead} s`, `${r.period.toFixed(2)} s`, `${r.theory.toFixed(2)} s`], [1, 2, 3]));
  $('forecastNote').textContent = `Meadow 5 (where the fastest firefly leads), 240 s at 1/480 s steps, lantern from 60 s, all flashes counted over the last 60 s. Without a lantern its beat is ${F.natural.toFixed(2)} s, faster than its fastest firefly's own period (${F.fastest.toFixed(2)} s); with a lantern on a fixed 1.6 s beat, each firefly flashes every ${F.fixed.toFixed(2)} s.`;
  $('paragraph').textContent = window.PARAGRAPH || '';
})();
