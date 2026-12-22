'use strict';
// The page: scans each line as you type. Runs meter.js in the browser with the dictionary inlined.
const M = window.METER;
const dict = M.loadDictionary();
const $ = (id) => document.getElementById(id);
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
      if (e) span.title = `${e.stress.length} syllable${e.stress.length > 1 ? 's' : ''}, stress ${e.stress.replace(/1/g, '/').replace(/0/g, 'x').replace(/2/g, '\\')} (${e.source === 'rules' ? 'guessed by rule' : 'from the dictionary'})`;
      text.append(span);
    }
    const marks = document.createElement('div');
    marks.className = 'marks';
    marks.textContent = r.syls.map((s) => (s.kind === 'S' || s.kind === 's' ? '/' : s.kind === '2' ? '\\' : 'x')).join(' ') + `   (${r.syllables} syllables)`;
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
    li.append(text, marks, verdict);
    return li;
  }));
  $('summary').textContent = metre && lines.length ? `${ok} of ${lines.length} lines fit` : '';
}
$('verse').addEventListener('input', render);
$('meant').addEventListener('change', render);
render();
