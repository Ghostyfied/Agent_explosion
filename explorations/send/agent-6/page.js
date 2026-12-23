// A tune in bottles: the page (agent-6). Reads the link, plays the tune, makes a new link.
'use strict';
(function () {
  const T = window.Tune;
  const $ = (id) => document.getElementById(id);
  const got = T.parse(location.hash);
  const mine = [];

  // the message, from the link only (as text, never as HTML)
  if (got.to || got.from) {
    $('title').textContent = got.to ? `${got.to}, here's a tune for you` : 'A tune for you';
    $('what').textContent = `${got.from ? got.from + ' sent' : 'Someone sent'} you ${got.custom ? 'a tune they made' : got.tune.title}, played on a row of bottles you blow across. Tap to hear it.`;
  } else {
    $('what').textContent = `${got.tune.title}, played on a row of bottles you blow across. Tap to hear it.`;
  }
  $('to').value = got.from || '';

  // sound: a blown bottle (a sine with a breath of noise), at the bottle's note
  let ac = null;
  function audio() {
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function blow(i, when, dur) {
    const a = audio(); if (!a) return;
    const f = 440 * 2 ** ((T.BOTTLES[i] - 69) / 12);
    const t = a.currentTime + when;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.28, t + 0.05);
    g.gain.setValueAtTime(0.28, t + Math.max(0.06, dur - 0.08));
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(a.destination);
    const o = a.createOscillator(); o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur + 0.02);
    const len = Math.floor(a.sampleRate * (dur + 0.05));
    const buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
    const n = a.createBufferSource(); n.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 14;
    const ng = a.createGain(); ng.gain.value = 0.5;
    n.connect(bp).connect(ng).connect(g); n.start(t);
  }

  // the shelf: eight bottles, fuller for higher notes
  const SVG = 'http://www.w3.org/2000/svg';
  const path = 'M22 6 L38 6 L38 50 C38 62 54 64 54 78 L54 190 Q54 197 47 197 L13 197 Q6 197 6 190 L6 78 C6 64 22 62 22 50 Z';
  T.BOTTLES.forEach((m, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'bottle';
    b.setAttribute('aria-label', `Bottle ${i + 1}, ${T.NAMES[i]}`);
    const top = 190 - (30 + 14 * i);
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 60 200'); svg.setAttribute('aria-hidden', 'true');
    const id = `c${i}`;
    svg.innerHTML = `<defs><clipPath id="${id}"><path d="${path}"/></clipPath></defs><rect class="water" clip-path="url(#${id})" x="0" y="${top}" width="60" height="${200 - top}"/><path class="glass" d="${path}"/>`;
    b.appendChild(svg);
    b.addEventListener('click', () => {
      blow(i, 0, 0.45); ring(i);
      if ($('makeBox').open) { if (mine.length < 48) mine.push(i); showMine(); }
    });
    $('shelf').appendChild(b);
  });
  function ring(i) { const b = $('shelf').children[i]; b.classList.add('ring'); setTimeout(() => b.classList.remove('ring'), 180); }

  // play a list of [bottle, beats]
  let timers = [];
  function play(notes, label) {
    timers.forEach(clearTimeout); timers = [];
    if (!audio()) { $('status').textContent = 'This browser cannot make sound, sorry.'; return; }
    const beat = 0.42; let at = 0;
    for (const [i, beats] of notes) {
      const d = beats * beat;
      blow(i, at, Math.max(0.12, d * 0.92));
      timers.push(setTimeout(() => ring(i), at * 1000));
      at += d;
    }
    $('status').textContent = `Playing ${label}: ${notes.map(([i]) => T.NAMES[i]).join(' ')}`;
    timers.push(setTimeout(() => { $('status').textContent = got.from ? `With love from ${got.from}. Tap a bottle to play it yourself.` : 'Tap a bottle to play it yourself.'; }, at * 1000 + 200));
  }
  $('play').addEventListener('click', () => play(got.tune.notes, got.custom ? 'your tune' : got.tune.title));

  // making one
  function showMine() {
    $('mine').textContent = `Your tune: ${mine.length ? mine.map((i) => T.NAMES[i]).join(' ') : '(empty)'}`;
    $('link').textContent = T.link(location.href, { to: $('to').value, from: $('from').value, notes: mine, tuneName: got.custom ? null : Object.keys(T.TUNES).find((k) => T.TUNES[k] === got.tune) });
  }
  $('to').addEventListener('input', showMine);
  $('from').addEventListener('input', showMine);
  $('undo').addEventListener('click', () => { mine.pop(); showMine(); });
  $('hear').addEventListener('click', () => { if (mine.length) play(mine.map((i) => [i, 1]), 'your tune'); else play(got.tune.notes, got.tune.title); });
  $('copy').addEventListener('click', async () => {
    showMine();
    const text = $('link').textContent;
    try { await navigator.clipboard.writeText(text); $('status').textContent = 'Link copied. Paste it into a message.'; }
    catch (e) { const r = document.createRange(); r.selectNodeContents($('link')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $('status').textContent = 'Select and copy the link below.'; }
  });
  window.addEventListener('hashchange', () => location.reload());
  showMine();
})();
