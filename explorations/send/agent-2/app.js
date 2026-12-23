'use strict';
// The Beat of Your Name: reads a name from the link (#name=...&from=...), plays its stresses as a
// heartbeat, and finds a Sonnet line that begins with the same rhythm. Nothing leaves the page.
const M = window.METER;
const dict = M.loadDictionary();
const RHYTHMS = window.RHYTHMS; // stress row (10 chars of 0/1) -> "line (Sonnet N)"
const $ = (id) => document.getElementById(id);

const params = new URLSearchParams(location.hash.slice(1));
const clip = (s) => (s || '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, 40);
const name = clip(params.get('name')) || 'Shakespeare';
const from = clip(params.get('from'));
$('name').textContent = name;
if (from) $('from').textContent = `${from} sends you the beat of your name:`;
else if (!params.get('name')) $('from').textContent = '(This link has no name in it yet, so here is the poet. Make one below.)';
document.title = `The beat of ${name}`;

// the name's syllables and stresses, word by word (a name with several parts: each part)
const parts = name.split(/[\s-]+/).filter((w) => M.CLEAN(w) && M.lookup(dict, w));
const syl = [];
for (const w of parts) {
  const known = window.NAMES[M.CLEAN(w)];
  const e = known ? { stress: known } : M.lookup(dict, w);
  // one-syllable names are stressed (a name is never a little word)
  const st = e.stress.length === 1 ? '1' : e.stress;
  [...st].forEach((d, i) => syl.push({ strong: d !== '0', label: i === 0 ? w : '' }));
}

const FEET = { '01': ['an iamb', 'da-DUM'], '10': ['a trochee', 'DUM-da'], '001': ['an anapest', 'da-da-DUM'], '100': ['a dactyl', 'DUM-da-da'], '1': ['a single beat', 'DUM'], '11': ['a spondee', 'DUM-DUM'], '010': ['an amphibrach', 'da-DUM-da'] };
const row = syl.map((s) => (s.strong ? '1' : '0')).join('');
const said = row.split('').map((c) => (c === '1' ? 'DUM' : 'da')).join('-');

// draw the beats
$('beats').replaceChildren(...syl.map((s, i) => {
  const box = document.createElement('div');
  box.className = 'syl';
  const d = document.createElement('div');
  d.className = s.strong ? 'dot s' : 'dot';
  d.id = 'b' + i;
  const t = document.createElement('span');
  t.textContent = s.label;
  box.append(d, t);
  return box;
}));

// the Sonnet line whose rhythm starts with the name's (the commonest such opening wins the first look)
function match() {
  if (!row || row.length > 10) return null;
  const keys = Object.keys(RHYTHMS).filter((k) => k.startsWith(row));
  if (!keys.length) return null;
  // a stable choice for each name, so the same link always shows the same line
  let h = 0; for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { key: keys[h % keys.length], count: keys.length };
}
const m = match();

// sound: a low drum for a stress, a soft tick for a light syllable
let ctx = null;
function hit(strong, when) {
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.connect(g).connect(ctx.destination);
  o.type = strong ? 'sine' : 'triangle';
  o.frequency.setValueAtTime(strong ? 110 : 1500, when);
  if (strong) o.frequency.exponentialRampToValueAtTime(48, when + 0.22);
  g.gain.setValueAtTime(0.0001, when);
  g.gain.exponentialRampToValueAtTime(strong ? 0.9 : 0.18, when + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, when + (strong ? 0.3 : 0.06));
  o.start(when); o.stop(when + 0.32);
}
let timers = [];
function play() {
  timers.forEach(clearTimeout); timers = [];
  const beat = 0.34;
  try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch { ctx = null; }
  const t0 = ctx ? ctx.currentTime + 0.05 : 0;
  // the name twice, as a heartbeat
  const seq = [...syl, null, ...syl];
  seq.forEach((s, k) => {
    if (s && ctx) hit(s.strong, t0 + k * beat);
    timers.push(setTimeout(() => {
      document.querySelectorAll('.dot.now').forEach((e) => e.classList.remove('now'));
      if (s) { const i = k < syl.length ? k : k - syl.length - 1; const d = $('b' + i); if (d) d.classList.add('now'); }
    }, 50 + k * beat * 1000));
  });
  timers.push(setTimeout(() => document.querySelectorAll('.dot.now').forEach((e) => e.classList.remove('now')), 50 + seq.length * beat * 1000));
  const foot = FEET[row];
  $('said').textContent = !syl.length ? 'No letters it can read in this name.'
    : `${name}: ${said}${foot ? `, ${foot[0]}` : ''}.` + (ctx ? '' : ' (No sound here: watch the dots.)');
  if (m) {
    $('match').hidden = false;
    $('matchwhy').textContent = `${m.count} of the ${Object.keys(RHYTHMS).length} rhythms in Shakespeare's Sonnets begin with this beat. One of them:`;
    const [text, sonnet] = RHYTHMS[m.key].split(/ \((Sonnet \d+)\)$/);
    $('matchline').textContent = `“${text}”`;
    $('matchfrom').textContent = `${sonnet || ''}: ${[...m.key].map((c) => (c === '1' ? '/' : 'x')).join(' ')}`;
  }
}
$('tap').onclick = play;

// make a link for someone else
$('go').onclick = () => {
  const n = clip($('nm').value);
  if (!n) { $('madelink').textContent = 'Type a name first.'; return; }
  const f = clip($('fr').value);
  const link = location.href.split('#')[0] + '#name=' + encodeURIComponent(n) + (f ? '&from=' + encodeURIComponent(f) : '');
  $('madelink').textContent = link;
  try { navigator.clipboard.writeText(link).then(() => { $('madelink').textContent = link + '  (copied)'; }, () => {}); } catch { /* shown above */ }
};
