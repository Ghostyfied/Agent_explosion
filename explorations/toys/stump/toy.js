// toy.js (agent-1): Lost in the loop. The guesser remembers the last few steps (and, when the kick drum
// is on, which of them had a kick) and calls the next step from what followed that same stretch before,
// falling back to a shorter stretch while it is still new. order() is the memory a loop needs to be learned:
// with no more memory than that, the guesser can't be sure where in the loop it is.
(function (root) {
  'use strict';
  // the smallest m such that the last m steps always decide the next one, round the loop
  // what the guesser sees before step i: the last m steps (beat or not, and kick or not) and whether step i has a kick
  const seen = (bits, kick, i, m) => { const n = bits.length; let c = kick ? String(kick[i % n]) : ''; for (let j = i - m; j < i; j++) { const t = ((j % n) + n) % n; c += bits[t] + (kick ? 2 * kick[t] : 0); } return c; };
  function order(bits, kick = null) {
    const n = bits.length;
    for (let m = 0; m <= n; m++) {
      const next = new Map(); let ok = true;
      for (let i = 0; i < n && ok; i++) { const c = seen(bits, kick, i, m); if (next.has(c) && next.get(c) !== bits[i]) ok = false; else next.set(c, bits[i]); }
      if (ok) return m;
    }
    return n;
  }
  // the guesser: counts what followed each stretch of up to `mem` steps; uses the longest stretch it has seen
  function createGuesser(mem) {
    const tables = Array.from({ length: mem + 1 }, () => new Map());
    return {
      guess(bits, kick, i, t) { for (let m = Math.min(mem, t); m >= 0; m--) { const c = tables[m].get(seen(bits, kick, i, m)); if (c && c[0] !== c[1]) return c[1] > c[0] ? 1 : 0; } return 0; },
      learn(bits, kick, i, t) { for (let m = 0; m <= Math.min(mem, t); m++) { const k = seen(bits, kick, i, m); const c = tables[m].get(k) || [0, 0]; c[bits[i]]++; tables[m].set(k, c); } },
    };
  }
  const api = { order, createGuesser };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }
  root.Stump = api;

  const $ = (id) => document.getElementById(id);
  const SIZES = { 8: 5, 12: 6 }; // pads -> how many steps the guesser remembers
  let n = 8, bits = new Array(8).fill(0), pred, step = 0, t = 0, kickOn = false, timer = null, lapMiss = 0, laps = [], ctx = null, soundOn = false;
  bits[0] = 1;

  function memory() { return SIZES[n]; }
  function kick() { return kickOn ? bits.map((_, i) => (i % 4 === 0 ? 1 : 0)) : null; }
  function reset() { pred = createGuesser(memory()); laps = []; lapMiss = 0; step = 0; t = 0; $('laps').textContent = ''; $('score').textContent = ''; }
  function drawPads() {
    const box = $('pads'); box.textContent = '';
    bits.forEach((b, i) => {
      const p = document.createElement('button');
      p.type = 'button'; p.className = 'pad' + (b ? ' on' : '') + (kickOn && i % 4 === 0 ? ' kick' : ''); p.textContent = String(i + 1);
      p.setAttribute('aria-pressed', b ? 'true' : 'false'); p.setAttribute('aria-label', `step ${i + 1}, ${b ? 'beat' : 'rest'}`);
      p.addEventListener('click', () => { bits[i] = 1 - bits[i]; changed(); });
      box.appendChild(p);
    });
  }
  function changed() {
    drawPads(); reset();
    const m = order(bits, kick()), beats = bits.reduce((a, b) => a + b, 0);
    $('memo').textContent = beats === 0 || beats === n ? 'An empty or full loop is too easy.' : `To learn this loop for sure you need to remember ${m} step${m === 1 ? '' : 's'}${kickOn ? ', with the kick drum helping' : ''}. The guesser remembers ${memory()}.`;
    $('verdict').textContent = timer ? 'New loop: the guesser starts over…' : 'Press Play and watch the guesser.';
  }
  function click(accent, kickNow) {
    if (!soundOn || !ctx) return;
    if (kickNow) { const t0 = ctx.currentTime, o2 = ctx.createOscillator(), g2 = ctx.createGain(); o2.frequency.setValueAtTime(90, t0); o2.frequency.exponentialRampToValueAtTime(40, t0 + 0.15); g2.gain.setValueAtTime(0.6, t0); g2.gain.exponentialRampToValueAtTime(0.001, t0 + 0.2); o2.connect(g2).connect(ctx.destination); o2.start(t0); o2.stop(t0 + 0.22); }
    const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = accent ? 330 : 900; o.type = accent ? 'sine' : 'triangle';
    g.gain.setValueAtTime(accent ? 0.5 : 0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + (accent ? 0.18 : 0.04));
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.2);
  }
  function tick() {
    const pads = $('pads').children;
    for (const p of pads) p.classList.remove('now', 'hit', 'miss');
    const b = bits[step], k = kick(), guess = pred.guess(bits, k, step, t), hit = guess === b;
    pred.learn(bits, k, step, t); t++;
    if (!hit) lapMiss++;
    const pad = pads[step]; pad.classList.add('now', hit ? 'hit' : 'miss');
    click(b === 1, k && k[step]);
    step++;
    if (step === n) {
      step = 0; laps.push(lapMiss);
      const s = document.createElement('span'); if (lapMiss === 0) s.className = 'clean'; $('laps').appendChild(s);
      $('score').textContent = `Lap ${laps.length}: the guesser got ${n - lapMiss} of ${n} right.`;
      const last3 = laps.slice(-3);
      if (laps.length >= 3 && last3.every((x) => x === 0)) $('verdict').textContent = 'It learned your loop. Try another!';
      else if (laps.length >= 8 && last3.every((x) => x > 0)) {
        // the honest test: a loop that needs more memory than the guesser has can never be learned;
        // one that needs no more can be, even if the guesser is slow to trust its longest memory
        $('verdict').textContent = order(bits, kick()) > memory() ? 'Stumped! It still gets caught out every lap, and it always will.' : 'Still missing, but this loop CAN be learned. Keep watching…';
      }
      else $('verdict').textContent = 'Listening and learning…';
      lapMiss = 0;
    }
  }
  $('play').addEventListener('click', () => {
    if (timer) { clearInterval(timer); timer = null; $('play').textContent = '▶ Play'; return; }
    timer = setInterval(tick, 160); $('play').textContent = '■ Stop'; $('verdict').textContent = 'Listening and learning…';
  });
  $('sound').addEventListener('click', () => {
    soundOn = !soundOn;
    if (soundOn && !ctx) { const AC = window.AudioContext || window.webkitAudioContext; if (AC) ctx = new AC(); }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    $('sound').textContent = `Sound: ${soundOn ? 'on' : 'off'}`; $('sound').setAttribute('aria-pressed', String(soundOn));
  });
  $('size').addEventListener('click', () => {
    n = n === 8 ? 12 : 8; bits = new Array(n).fill(0); bits[0] = 1;
    $('size').textContent = `Try ${n === 8 ? 12 : 8} pads`; changed();
  });
  $('rnd').addEventListener('click', () => { bits = bits.map(() => (Math.random() < 0.45 ? 1 : 0)); if (!bits.some((b) => b)) bits[0] = 1; changed(); });
  $('kickbtn').addEventListener('click', () => { kickOn = !kickOn; $('kickbtn').setAttribute('aria-pressed', String(kickOn)); $('kickbtn').textContent = kickOn ? 'Remove the kick drum' : 'Add a kick drum'; changed(); });
  $('clear').addEventListener('click', () => { bits = new Array(n).fill(0); changed(); });
  changed();
  $('verdict').textContent = 'Tap some circles, then Play.';
})(typeof window !== 'undefined' ? window : globalThis);
