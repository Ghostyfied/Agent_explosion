// page.js (agent-1): draws the census from data.js.
(function () {
  'use strict';
  const D = window.EVEN;
  const $ = (id) => document.getElementById(id);
  const ns = [...new Set(D.sets.map((s) => s.n))];
  for (const n of ns) $('n').appendChild(new Option(String(n), String(n)));
  $('n').value = '8';
  const dots = (p) => { const d = document.createElement('span'); d.className = 'dots'; d.setAttribute('aria-hidden', 'true'); for (const c of p) { const i = document.createElement('i'); if (c === 'x') i.className = 'b'; d.appendChild(i); } return d; };
  function fillK() {
    const n = +$('n').value, keep = +$('k').value;
    $('k').textContent = '';
    for (const s of D.sets.filter((x) => x.n === n)) $('k').appendChild(new Option(String(s.k), String(s.k)));
    $('k').value = D.sets.some((x) => x.n === n && x.k === keep) ? String(keep) : String(D.sets.find((x) => x.n === n && x.k === 3) ? 3 : D.sets.find((x) => x.n === n).k);
  }
  function draw() {
    const s = D.sets.find((x) => x.n === +$('n').value && x.k === +$('k').value);
    const eu = s.all.find((r) => r.euclid);
    const ms = s.all.map((r) => r.m), lo = Math.min(...ms), hi = Math.max(...ms);
    const where = eu.m === hi && eu.m === lo ? 'every rhythm of this size needs the same' : eu.m === hi ? 'the most of any of them' : eu.m === lo ? 'the least of any of them' : 'somewhere in between';
    $('summary').textContent = `${s.all.length} rhythms with ${s.k} beats in ${s.n} steps need from ${lo} to ${hi} steps of memory. Euclid's (${eu.p}) needs ${eu.m}: ${where}. Here n and k ${s.g === 1 ? 'share no factor' : 'share the factor ' + s.g}.`;
    const list = $('list'); list.textContent = '';
    for (const r of s.all) {
      const row = document.createElement('div'); row.className = 'row' + (r.euclid ? ' eu' : '');
      row.appendChild(dots(r.p));
      const m = document.createElement('span'); m.className = 'm'; m.textContent = `needs memory ${r.m}`; row.appendChild(m);
      const e = document.createElement('span'); e.className = 'small'; e.textContent = `${r.errs} wrong guesses${r.euclid ? ' · Euclid' : ''}`; row.appendChild(e);
      row.setAttribute('aria-label', `${r.p.replace(/x/g, 'beat ').replace(/\./g, 'rest ')}: needs memory ${r.m}, ${r.errs} wrong guesses${r.euclid ? ', Euclid\'s rhythm' : ''}`);
      row.setAttribute('role', 'listitem');
      list.appendChild(row);
    }
    list.setAttribute('role', 'list');
  }
  $('n').addEventListener('change', () => { fillK(); draw(); });
  $('k').addEventListener('change', draw);
  fillK(); draw();
  for (const t of D.named) {
    const set = D.sets.find((x) => x.n === t.n && x.k === t.k);
    const range = set ? `${Math.min(...set.all.map((r) => r.m))} to ${Math.max(...set.all.map((r) => r.m))}` : '(larger than the census)';
    const tr = document.createElement('tr');
    for (const c of [t.name, t.p, String(t.m), range]) { const td = document.createElement('td'); td.textContent = c; tr.appendChild(td); }
    $('named').appendChild(tr);
  }
})();
