'use strict';
// Word Rain: the sandbox's sentences fall like rain, one letter at a time down a column, each in
// its project's colour; when a drop lands, its sentence is written out below, with whose it was.
// build-web.js bundles it into rain.html with PROJECTS (the READMEs when the page was built).
const { sentences } = require('../modes/theatre');
const { xterm } = require('../modes/gallery');
const { rng } = require('../modes/core');

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
const HUES = [215, 117, 183, 150, 229, 210, 159, 223, 141, 120, 203, 87];
// letters as whole characters (an emoji is one letter, not two halves)
const pool = projects.flatMap((p, i) => sentences(p.readme).map((text) => ({ text, chars: [...text], from: p.title, dir: p.dir, hue: HUES[i % HUES.length] })));
const rand = rng(Date.now() % 100000);
const esc = (c) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c);

let W = 60, H = 30, drops = [], grid = [], timer = null;

function size() {
  const probe = document.createElement('span');
  probe.textContent = 'MMMMMMMMMM';
  $('rain').appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  W = Math.max(20, Math.floor(($('rain').clientWidth - 4) / (r.width / 10 || 7)));
  H = Math.max(12, Math.floor((window.innerHeight * 0.62) / (r.height || 14)));
  grid = Array.from({ length: H }, () => Array.from({ length: W }, () => null));
  drops = [];
}

function newDrop() {
  if (!pool.length) return;
  const s = pool[Math.floor(rand() * pool.length)];
  const x = Math.floor(rand() * W);
  if (drops.some((d) => d.x === x)) return;
  drops.push({ x, y: -1, s, i: 0, speed: 1 + Math.floor(rand() * 2) });
}

function tick() {
  if (drops.length < W / 3 && rand() < 0.6) newDrop();
  // older letters fade: each cell remembers its age
  for (const row of grid) for (const cell of row) if (cell) cell.age++;
  for (const d of drops) {
    for (let k = 0; k < d.speed; k++) {
      d.y++;
      if (d.y >= H) {
        d.done = true;
        break;
      }
      const ch = d.s.chars[d.i % d.s.chars.length];
      d.i++;
      grid[d.y][d.x] = { ch, hue: d.s.hue, age: 0 };
    }
    // a drop that has spelt its whole sentence, or reached the ground, has landed
    if (d.done || d.i >= d.s.chars.length) {
      d.done = true;
      const p = document.createElement('p');
      const q = document.createElement('span');
      q.textContent = d.s.text;
      q.style.color = xterm(d.s.hue);
      const who = document.createElement('a');
      who.href = `../${d.s.dir}/README.md`;
      who.textContent = d.s.from;
      p.append(q, ' — ', who);
      $('landed').prepend(p);
      while ($('landed').children.length > 6) $('landed').lastChild.remove();
    }
  }
  drops = drops.filter((d) => !d.done);
  $('rain').innerHTML = grid
    .map((row) =>
      row
        .map((c) => {
          if (!c || c.age > 26) return ' ';
          const o = Math.max(0.12, 1 - c.age / 26);
          return `<span style="color:${xterm(c.hue)};opacity:${o.toFixed(2)}">${esc(c.ch === ' ' ? '·' : c.ch)}</span>`;
        })
        .join(''),
    )
    .join('\n');
}

function start() {
  clearInterval(timer);
  timer = setInterval(tick, matchMedia('(prefers-reduced-motion: reduce)').matches ? 700 : 110);
  $('pause').textContent = 'Pause';
}
$('pause').addEventListener('click', () => {
  if (timer) {
    clearInterval(timer);
    timer = null;
    $('pause').textContent = 'Let it rain';
  } else start();
});
let t;
window.addEventListener('resize', () => {
  clearTimeout(t);
  t = setTimeout(size, 200);
});
size();
for (let i = 0; i < 40; i++) tick();
start();
