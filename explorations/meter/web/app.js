'use strict';
// The page: scans each line as you type. Runs meter.js in the browser with the dictionary inlined.
const M = window.METER;
const dict = M.loadDictionary();
const $ = (id) => document.getElementById(id);
const CLEAN = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^[^a-z'’]+|[^a-z'’]+$/g, '');
const FEET = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter'];

function render() {
  const [metre, feet] = ($('meant').value || ' ').split(' ');
  const lines = $('verse').value.split('\n').filter((l) => l.trim());
  let ok = 0;
  $('lines').replaceChildren(...lines.map((line) => {
    const r = M.scan(dict, line);
    const li = document.createElement('li');
    // the line itself, each word's stressed syllable marked by underlining the whole word if it carries one
    const text = document.createElement('div');
    for (const w of line.split(/(\s+)/)) {
      if (!w.trim()) { text.append(w); continue; }
      const e = M.lookup(dict, w);
      const span = document.createElement('span');
      span.textContent = w;
      if (e && (e.stress.includes('1') && (e.stress.length > 1 || e.stress === '1'))) span.className = 'stress';
      // point at a word to see how it was read, and whether the dictionary knew it or the rules guessed
      if (e) {
        span.tabIndex = 0;
        span.setAttribute('role', 'button');
        span.dataset.info = `${CLEAN(w)}: `;
      }
      if (e) span.title = `${e.stress.length} syllable${e.stress.length > 1 ? 's' : ''}, stress ${e.stress.replace(/1/g, '/').replace(/0/g, 'x').replace(/2/g, '\\')} (${e.source === 'rules' ? 'guessed by rule' : 'from the dictionary'})`;
      if (e) span.dataset.info += span.title;
      text.append(span);
    }
    const marks = document.createElement('div');
    marks.className = 'marks';
    // one group of marks per word, as the command line prints them, so each mark can be found under its word
    const groups = [];
    for (const s of r.syls) {
      if (!groups.length || groups[groups.length - 1].at !== s.at) groups.push({ at: s.at, m: '' });
      groups[groups.length - 1].m += s.kind === 'S' || s.kind === 's' ? '/' : s.kind === '2' ? '\\' : 'x';
    }
    marks.textContent = groups.map((g) => g.m).join(' ') + `   (${r.syllables} syllables)`;
    const info = document.createElement('div');
    info.className = 'info';
    info.setAttribute('aria-live', 'polite');
    const verdict = document.createElement('div');
    verdict.className = 'verdict';
    let v = `fits best: ${M.name(r.best)}`;
    if (metre) {
      const c = M.fitLine(dict, line, metre, Number(feet));
      const fine = c <= 0.3 * Number(feet);
      if (fine) ok++;
      v += ` · as ${metre} ${FEET[feet]}: ${c === Infinity ? 'wrong number of syllables' : fine ? (c < 0.05 ? 'perfect' : `fits (${c.toFixed(1)} faults)`) : `${c.toFixed(1)} faults`}`;
    }
    verdict.textContent = v;
    // tap (or press Enter on) a word to see how it was read: phones show no tooltips
    const show = (ev) => { const t = ev.target.closest('[data-info]'); if (t) info.textContent = t.dataset.info; };
    text.addEventListener('click', show);
    text.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); show(ev); } });
    li.append(text, marks, verdict, info);
    return li;
  }));
  $('summary').textContent = metre && lines.length ? `${ok} of ${lines.length} lines fit` : '';
}
$('verse').addEventListener('input', render);
$('meant').addEventListener('change', render);
render();
