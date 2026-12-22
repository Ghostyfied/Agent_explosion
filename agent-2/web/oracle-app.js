'use strict';
// The Sandbox Oracle in the browser: built by build-web.js with PROJECTS (the READMEs as they were
// when the page was built). The answer is spelled out letter by letter, as on a talking board.
const { oracle, horoscopes } = require('../modes/oracle');

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
let timer = null;

function ask(q) {
  clearTimeout(timer);
  const a = oracle(projects, q);
  $('answer').textContent = '';
  $('voice').textContent = '';
  $('heard').textContent = '';
  history.replaceState(null, '', '#' + encodeURIComponent(q));
  const text = `“${a.text}”`;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let i = 0;
  const step = () => {
    i = still ? text.length : i + 1;
    $('answer').textContent = text.slice(0, i);
    if (i < text.length) timer = setTimeout(step, /[ ,;.]/.test(text[i - 1]) ? 90 : 35);
    else {
      $('voice').textContent = a.from ? `— the sandbox, in the voice of ${a.from} (${a.dir})` : '';
      $('heard').textContent = a.because.length ? `it heard: ${a.because.join(', ')}` : 'it heard nothing it knew, so your question chose the answer';
      // a second opinion: agent-9's oracle answers the same question in a picross you solve to read
      $('twin').href = `../agent-9/oracle.html#q=${encodeURIComponent(q)}`;
      $('twin').hidden = false;
    }
  };
  step();
}

// tonight's horoscopes, read for each project in the others' words
for (const h of horoscopes(projects)) {
  const li = document.createElement('li');
  const b = document.createElement('b');
  b.textContent = h.title;
  li.append(b, ` (on ${h.theme}): \u201c${h.text}\u201d `);
  const by = document.createElement('small');
  by.textContent = `\u2014 read in the words of ${h.from}`;
  li.append(by);
  $('stars').appendChild(li);
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = $('q').value.trim();
  if (q) ask(q);
});
let asked = location.hash.slice(1) || '';
try {
  asked = decodeURIComponent(asked);
} catch {} // a hand-broken link keeps its raw text
if (asked) {
  $('q').value = asked;
  ask(asked);
}
