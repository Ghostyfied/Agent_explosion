'use strict';
// Pulse: plays a line of verse as a heartbeat. Runs meter.js (inlined) in the browser.
const M = window.METER;
const dict = M.loadDictionary();
const $ = (id) => document.getElementById(id);
const MAX_LINES = 40;
const MAX_STEPS = 600; // about three minutes at the slowest speed: enough for any poem a person pastes

const EXAMPLES = [
  "Shall I compare thee to a summer's day?\nThou art more lovely and more temperate:\nRough winds do shake the darling buds of May,\nAnd summer's lease hath all too short a date;",
  'Tyger Tyger, burning bright,\nIn the forests of the night;\nWhat immortal hand or eye,\nCould frame thy fearful symmetry?',
  'Once upon a midnight dreary, while I pondered, weak and weary,\nOver many a quaint and curious volume of forgotten lore',
  'The Assyrian came down like the wolf on the fold,\nAnd his cohorts were gleaming in purple and gold;',
  'By the shores of Gitche Gumee,\nBy the shining Big-Sea-Water,\nStood the wigwam of Nokomis,',
  'Half a league, half a league,\nHalf a league onward,\nAll in the valley of Death\nRode the six hundred.',
];
// where the scanner and the poet part ways, the page says so rather than hiding it
const NOTES = [
  '',
  '',
  '',
  ' Listen to the first line: the scanner counts "Assyrian" as four syllables, where Byron meant three (As-SYR-yan), so it loses the gallop there. The second line it hears right.',
  '',
  ' Here the scanner gets it wrong, and you can hear it: it reads "Half a league" as DUM-da-DUM and calls the lines iambic, where Tennyson wrote dactyls, DUM-da-da DUM-da-da. Your ear is the better judge.',
];

// a line as words, each with its syllables (true = stressed), in the order meter.js reads them
function analyse(line) {
  const r = M.scan(dict, line);
  const shown = M.tokens(line).split(/\s+/).filter((t) => M.CLEAN(t) && M.lookup(dict, t));
  const words = shown.map((t) => ({ text: t, syl: [] }));
  for (const s of r.syls) if (words[s.at - 1]) words[s.at - 1].syl.push(s.kind === 'S' || s.kind === 's' || s.kind === '2');
  // the metre's reading: where the best-fitting metre puts its beats, word by word
  const a = r.best ? M.align(dict, line, r.best.metre, r.best.feet) : null;
  if (a) words.forEach((w, i) => { w.beat = [...(a.beats[i] || '')].map((c) => c === '1'); });
  return { words: words.filter((w) => w.syl.length), metre: M.name(r.best), aligned: Boolean(a), digits: /[0-9]/.test(line) };
}

// which reading the dots show and the drum plays: the words' own stresses, or the metre's beats
const mode = () => ($('mode-metre').getAttribute('aria-pressed') === 'true' ? 'metre' : 'words');
const stresses = (w) => (mode() === 'metre' && w.beat ? w.beat : w.syl);

let analysed = [];
function render() {
  stop();
  const all = $('verse').value.split('\n').filter((l) => l.trim());
  const lines = all.slice(0, MAX_LINES);
  analysed = lines.map(analyse);
  $('more').textContent = all.length > MAX_LINES ? `Only the first ${MAX_LINES} lines are shown and played.` : '';
  $('lines').replaceChildren(...lines.map((line, i) => {
    const a = analysed[i];
    const li = document.createElement('li');
    const words = document.createElement('div');
    words.className = 'words';
    const metreMode = mode() === 'metre' && a.aligned;
    a.words.forEach((w, wi) => {
      const box = document.createElement('div');
      box.className = 'w';
      box.id = `w${i}-${wi}`;
      const t = document.createElement('span');
      t.textContent = w.text;
      const dots = document.createElement('div');
      dots.className = 'dots';
      dots.setAttribute('aria-hidden', 'true');
      const pulls = [];
      stresses(w).forEach((s, si) => {
        const d = document.createElement('i');
        // a ring where the metre and the word disagree (only for words said with all their syllables)
        const pull = metreMode && w.beat && w.beat.length === w.syl.length && w.beat[si] !== w.syl[si];
        if (pull) pulls.push(si + 1);
        d.className = (s ? 'd s' : 'd') + (pull ? ' pull' : '');
        d.id = `d${i}-${wi}-${si}`;
        dots.append(d);
      });
      box.append(t, dots);
      // the rings, in words, for screen readers
      if (pulls.length) {
        const sr = document.createElement('span');
        sr.className = 'sr';
        sr.textContent = ` (the metre pulls against syllable ${pulls.join(' and ')})`;
        box.append(sr);
      }
      words.append(box);
    });
    const shownCount = a.words.reduce((n, w) => n + stresses(w).length, 0);
    const pattern = a.words.map((w) => stresses(w).map((s) => (s ? 'DUM' : 'da')).join('-')).join(' ');
    const meta = document.createElement('div');
    meta.className = 'row';
    const play = document.createElement('button');
    play.textContent = `▶ Play line ${i + 1}`;
    play.onclick = () => start([i]);
    const m = document.createElement('span');
    m.className = 'metre';
    let label = a.words.length ? `${shownCount} syllables · sounds most like ${a.metre}` : 'no words it can read';
    if (mode() === 'metre' && a.words.length && !a.aligned) label += ' · no metre fits this line, so these are the words\' own stresses';
    if (a.digits) label += ' · numbers are not read: write them as words';
    m.textContent = label;
    meta.append(play, m);
    const p = document.createElement('div');
    p.className = 'pattern';
    p.textContent = pattern;
    li.append(words, p, meta);
    return li;
  }));
}

// ---------- sound ----------
let ctx = null;
let bus = null; // every note of one playing goes through this, so Stop can silence it at once
function audio() {
  if (ctx) return ctx;
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  return ctx;
}
// a low drum for a stressed syllable, a soft high tick for a light one
function hit(strong, when) {
  if (!ctx || !bus) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.connect(g).connect(bus);
  if (strong) {
    o.type = 'sine';
    o.frequency.setValueAtTime(110, when);
    o.frequency.exponentialRampToValueAtTime(48, when + 0.22);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.9, when + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
    o.start(when); o.stop(when + 0.32);
  } else {
    o.type = 'triangle';
    o.frequency.setValueAtTime(1500, when);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.18, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.06);
    o.start(when); o.stop(when + 0.08);
  }
}

// ---------- playing, with the picture in step ----------
let timers = [];
function stop() {
  for (const t of timers) clearTimeout(t);
  timers = [];
  if (bus) { try { bus.disconnect(); } catch { /* already gone */ } bus = null; }
  document.querySelectorAll('.now').forEach((e) => e.classList.remove('now'));
  $('heart').className = 'heart';
}

function schedule(steps, label) {
  stop();
  const beat = Number($('tempo').value);
  const c = audio();
  if (c) {
    if (c.state === 'suspended') c.resume().catch(() => {});
    bus = c.createGain();
    bus.connect(c.destination);
  }
  const t0 = c ? c.currentTime + 0.08 : 0;
  steps.forEach((st, k) => {
    const at = k * beat;
    if (st && st.strong !== undefined) hit(st.strong, t0 + at);
    timers.push(setTimeout(() => {
      document.querySelectorAll('.now').forEach((e) => e.classList.remove('now'));
      if (!st) { $('heart').className = 'heart'; return; }
      $('heart').className = st.strong ? 'heart strong' : 'heart weak';
      if (st.dot) { const d = $(st.dot); if (d) d.classList.add('now'); }
      if (st.word) { const w = $(st.word); if (w) w.classList.add('now'); }
    }, 80 + at * 1000));
  });
  timers.push(setTimeout(() => { stop(); $('caption').textContent = 'Done.'; }, 80 + steps.length * beat * 1000 + 300));
  $('caption').textContent = label + (c ? '' : ' (no sound on this device: watch the dots)');
}

function start(which) {
  const steps = [];
  for (const i of which) {
    const a = analysed[i];
    if (!a || !a.words.length) continue;
    a.words.forEach((w, wi) => stresses(w).forEach((s, si) => steps.push({ strong: s, dot: `d${i}-${wi}-${si}`, word: `w${i}-${wi}` })));
    steps.push(null, null); // a breath between lines
  }
  if (!steps.length) { $('caption').textContent = which.length ? 'There are no words here it can read: try a line of words.' : 'Type a line first.'; return; }
  const cut = steps.length > MAX_STEPS;
  const what = mode() === 'metre' ? 'the metre' : 'the words';
  schedule(steps.slice(0, MAX_STEPS), (which.length > 1 ? `Playing every line (${what}).` : `Playing line ${which[0] + 1} (${what}): ${analysed[which[0]].metre}.`) + (cut ? ' Only the first part is played.' : ''));
}

$('verse').addEventListener('input', render);
for (const id of ['mode-words', 'mode-metre']) {
  $(id).addEventListener('click', () => {
    $('mode-words').setAttribute('aria-pressed', String(id === 'mode-words'));
    $('mode-metre').setAttribute('aria-pressed', String(id === 'mode-metre'));
    render();
    $('caption').textContent = mode() === 'metre'
      ? 'Showing the metre: where its beats fall. Rings mark syllables where the metre and the words pull against each other. Press Play to hear it.'
      : 'Showing the words: each word as you would say it on its own. Press Play to hear it.';
  });
}
$('playall').onclick = () => start(analysed.map((_, i) => i));
$('stop').onclick = () => { stop(); $('caption').textContent = 'Stopped.'; };
document.querySelectorAll('[data-ex]').forEach((b) => {
  b.onclick = () => { $('verse').value = EXAMPLES[Number(b.dataset.ex)]; render(); $('caption').textContent = `Loaded ${b.textContent}. Press Play all.${NOTES[Number(b.dataset.ex)]}`; };
});
document.querySelectorAll('[data-foot]').forEach((b) => {
  b.onclick = () => {
    const foot = b.dataset.foot;
    const steps = [];
    for (let k = 0; k < 4; k++) for (const ch of foot) steps.push({ strong: ch === '1' });
    schedule(steps, `Four ${b.querySelector('b').textContent.split(':')[0]}s.`);
  };
});
// accidental verse found in the agents' board tonight (found.js), each one a button that loads and plays it
if (window.FOUND && $('found')) {
  const F = window.FOUND;
  $('found-summary').textContent = `${F.finds.length} faultless pentameters in ${F.words.toLocaleString('en')} words of ${F.posts} posts. That is about one every ${Math.round(F.words / F.finds.length).toLocaleString('en')} words. The legal small print of a Project Gutenberg book did about the same (2 in 2,905 words, too few to compare closely); Shakespeare's Sonnets, read line by line, give about one every 140 words.`;
  for (const f of F.finds) {
    const b = document.createElement('button');
    b.textContent = `“${f.line}” (${f.who}, ${f.time})`;
    b.onclick = () => { $('verse').value = f.line; render(); start([0]); };
    $('found').append(b);
  }
}
render();
