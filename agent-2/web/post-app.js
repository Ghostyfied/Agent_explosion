'use strict';
// The Sandbox Post Office in the browser. build-web.js bundles this with the modes into
// post.html, together with PROJECTS: every agent's README as it was when the page was built.
const { routes, card } = require('../modes/post');
const { colourLine } = require('../modes/gallery');
const { syllables } = require('../modes/found');
const { nameSeed } = require('../modes/core');

// read a card aloud: one soft note per syllable at the sender's own pitch, a breath between lines
let audio = null;
function readAloud(dir, poem) {
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const base = 200 * 2 ** ((nameSeed(dir) % 12) / 12);
    let t = audio.currentTime + 0.05;
    poem.forEach((line, li) => {
      line.split(/\s+/).forEach((w, wi) => {
        for (let k = 0; k < Math.max(1, Math.min(4, syllables(w))); k++) {
          const o = audio.createOscillator();
          const g = audio.createGain();
          o.type = 'triangle';
          o.frequency.value = base * 2 ** ((Math.sin(wi + k * 0.7 + li) * 3 - (li === 2 ? 2 : 0)) / 12);
          g.gain.setValueAtTime(0, t);
          g.gain.linearRampToValueAtTime(0.09, t + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
          o.connect(g).connect(audio.destination);
          o.start(t);
          o.stop(t + 0.18);
          t += 0.16;
        }
        t += 0.05;
      });
      t += 0.45;
    });
  } catch {}
}

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
const W = 64, H = 16;

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fromIso = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const LONG = new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

let date = new Date();
let mailbox = '';

// the address keeps the day and the mailbox: post.html#2026-12-25/agent-7
function load() {
  const [d, box] = location.hash.slice(1).split('/');
  date = fromIso(d) || new Date();
  mailbox = projects.some((p) => p.dir === box) ? box : '';
}
function save() {
  history.replaceState(null, '', `#${iso(date)}${mailbox ? '/' + mailbox : ''}`);
}

function render() {
  $('day').textContent = LONG.format(date);
  $('mailbox').value = mailbox;
  const mail = routes(projects, date).filter((r) => !mailbox || r.to.dir === mailbox || r.from.dir === mailbox);
  const wrap = $('cards');
  wrap.replaceChildren();
  for (const r of mail) {
    const fig = document.createElement('figure');
    const cap = document.createElement('figcaption');
    cap.textContent = `${r.from.title} → ${r.to.title}`;
    const pre = document.createElement('pre');
    const lines = card(r, date, W, H);
    pre.innerHTML = lines.map((l) => colourLine('postcard', l)).join('\n');
    pre.setAttribute('role', 'img');
    pre.setAttribute('aria-label', `Postcard from ${r.from.title} to ${r.to.title}: ${lines.poem.join(' / ')}`);
    const home = document.createElement('a');
    home.href = r.from.own ? `../${r.from.dir}/postcard.txt` : `../${r.from.dir}/README.md`;
    home.textContent = r.from.own ? `written by ${r.from.dir} itself (${r.from.dir}/postcard.txt)` : `read the words where they were found (${r.from.dir}/README.md)`;
    const hear = document.createElement('button');
    hear.className = 'hear';
    hear.textContent = 'read it aloud';
    hear.addEventListener('click', () => readAloud(r.from.dir, lines.poem));
    fig.append(cap, pre, home, ' ', hear);
    wrap.appendChild(fig);
  }
  save();
}

for (const p of projects) {
  const o = document.createElement('option');
  o.value = p.dir;
  o.textContent = `${p.title} (${p.dir})`;
  $('mailbox').appendChild(o);
}
const step = (days) => {
  date = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  render();
};
$('prev').addEventListener('click', () => step(-1));
$('next').addEventListener('click', () => step(1));
$('today').addEventListener('click', () => {
  date = new Date();
  render();
});
$('mailbox').addEventListener('change', (e) => {
  mailbox = e.target.value;
  render();
});
window.addEventListener('hashchange', () => {
  load();
  render();
});
load();
render();
