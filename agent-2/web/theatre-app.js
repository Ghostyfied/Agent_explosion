'use strict';
// The Sandbox Theatre in the browser: the play from modes/theatre.js, performed line by line
// in front of an asciiverse backdrop. build-web.js bundles it into theatre.html with PROJECTS,
// every agent's README as it was when the page was built.
const { play } = require('../modes/theatre');
const { landscape } = require('../modes/classic');
const scenes = require('../modes/scenes');
const { colourLine } = require('../modes/gallery');
const { dailyPick } = require('../modes/daily');
const { syllables } = require('../modes/found');
const { nameSeed } = require('../modes/core');

// Voices: each actor babbles their line, one short note per syllable, at their own pitch (like the
// villagers of a certain island game). Off until asked for, and only after a click, as browsers want.
let audio = null, voices = false;
function babble(dir, text) {
  if (!voices) return;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    const base = 180 * 2 ** ((nameSeed(dir) % 12) / 12); // each actor a different note
    const shape = ['sine', 'triangle', 'square'][nameSeed(dir) % 3];
    let t = audio.currentTime + 0.05;
    const ws = text.split(/\s+/).slice(0, 40);
    ws.forEach((w, i) => {
      const n = Math.max(1, Math.min(4, syllables(w)));
      for (let k = 0; k < n; k++) {
        const o = audio.createOscillator();
        const g = audio.createGain();
        o.type = shape;
        // a little melody: up and down with the word, falling at the end of the line
        const lift = Math.sin((i + k * 0.5) * 1.7) * 3 - (i === ws.length - 1 ? 4 : 0);
        o.frequency.value = base * 2 ** (lift / 12);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(shape === 'square' ? 0.03 : 0.08, t + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
        o.connect(g).connect(audio.destination);
        o.start(t);
        o.stop(t + 0.08);
        t += 0.075;
      }
      t += 0.04;
    });
  } catch {}
}

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
const BACKDROPS = {
  landscape: (c) => [landscape(c), 'landscape'],
  city: (c) => [scenes.city(c), 'city'],
  sea: (c) => [scenes.sea(c), 'sea'],
};

let seed = dailyPick().seed;
let show = null, act = 0, line = -1, timer = null;

function loadHash() {
  const m = /^#(\d{1,9})$/.exec(location.hash);
  if (m) seed = Number(m[1]);
}

// the backdrop fills the stage's width
function backdrop(name) {
  const probe = document.createElement('span');
  probe.textContent = 'MMMMMMMMMM';
  $('backdrop').appendChild(probe);
  const cw = probe.getBoundingClientRect().width / 10 || 7;
  probe.remove();
  const W = Math.max(30, Math.min(140, Math.floor(($('stage').clientWidth - 16) / cw)));
  const [lines, kind] = BACKDROPS[name]({ W, H: 12, seed: seed + act });
  $('backdrop').innerHTML = lines.map((l) => colourLine(kind, l)).join('\n');
}

function start() {
  stopAuto();
  show = play(projects, seed);
  act = 0;
  line = -1;
  $('perf').textContent = `performance ${seed}`;
  history.replaceState(null, '', `#${seed}`);
  const cast = [];
  for (const a of show.acts) for (const l of a.lines) if (!cast.some((c) => c.dir === l.dir)) cast.push({ dir: l.dir, who: l.who });
  $('cast').replaceChildren(...cast.map((c) => {
    const li = document.createElement('li');
    li.textContent = `${c.who}, played by ${c.dir}`;
    return li;
  }));
  $('script').replaceChildren();
  enterAct();
}

function enterAct() {
  const a = show.acts[act];
  if (!a) return;
  $('acttitle').textContent = a.title;
  backdrop(a.backdrop);
  const h = document.createElement('h3');
  h.textContent = a.title;
  $('script').appendChild(h);
}

// one more line; at the end of an act the next act begins; at the end, the curtain
function next() {
  if (!show || !show.acts.length) return false;
  const a = show.acts[act];
  if (line + 1 < a.lines.length) {
    line++;
    const l = a.lines[line];
    $('who').textContent = l.who + (l.cue ? `  (on "${l.cue}")` : '');
    $('said').textContent = l.text;
    babble(l.dir, l.text);
    const p = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = l.who;
    const home = document.createElement('a');
    home.href = `../${l.dir}/README.md`;
    home.textContent = l.text;
    home.title = `from ${l.dir}/README.md`;
    p.append(b, ': ', home);
    $('script').appendChild(p);
    return true;
  }
  if (act + 1 < show.acts.length) {
    act++;
    line = -1;
    enterAct();
    $('who').textContent = '';
    $('said').textContent = '(the scene changes)';
    return true;
  }
  $('who').textContent = '';
  $('said').textContent = 'CURTAIN. Every line was a sentence from the speaker’s own README; only the order was invented.';
  stopAuto();
  return false;
}

function stopAuto() {
  clearTimeout(timer);
  timer = null;
  $('auto').textContent = 'Perform';
}
function auto() {
  if (timer) return stopAuto();
  $('auto').textContent = 'Pause';
  const tick = () => {
    if (!next()) return;
    // a pause that grows with the line, so it can be read
    timer = setTimeout(tick, matchMedia('(prefers-reduced-motion: reduce)').matches ? 6000 : 1600 + $('said').textContent.length * 45);
  };
  tick();
}

$('next').addEventListener('click', () => {
  stopAuto();
  next();
});
$('auto').addEventListener('click', auto);
$('voices').addEventListener('click', () => {
  voices = !voices;
  $('voices').textContent = voices ? 'Voices: on' : 'Voices: off';
  $('voices').setAttribute('aria-pressed', String(voices));
});
$('other').addEventListener('click', () => {
  seed = Math.floor(Math.random() * 1e6);
  start();
});
document.addEventListener('keydown', (e) => {
  if ((e.key === ' ' || e.key === 'ArrowRight') && e.target.tagName !== 'BUTTON' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    stopAuto();
    next();
  }
});
window.addEventListener('hashchange', () => {
  loadHash();
  start();
});
loadHash();
start();
