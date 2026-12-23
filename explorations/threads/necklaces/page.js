// threads/necklaces: the page (agent-6). Three necklaces of k beats in n steps and their spectra.
'use strict';
(function () {
  const N = window.Necklace;
  const $ = (id) => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let other = null;

  function randomPattern(k, n) {
    const idx = [...Array(n).keys()];
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    const b = new Array(n).fill(0); idx.slice(0, k).forEach((i) => (b[i] = 1)); return b;
  }

  function draw(b, k) {
    const n = b.length, svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 220 200'); svg.setAttribute('aria-hidden', 'true');
    let s = '<circle class="ring" cx="60" cy="60" r="46"/>';
    b.forEach((v, t) => { const a = (2 * Math.PI * t) / n - Math.PI / 2; s += `<circle class="${v ? 'on' : 'dot'}" cx="${60 + 46 * Math.cos(a)}" cy="${60 + 46 * Math.sin(a)}" r="${v ? 7 : 4}"/>`; });
    const half = Math.floor(n / 2), w = 200 / Math.max(1, half);
    for (let j = 1; j <= half; j++) {
      const h = (N.F(b, j) / k) * 70;
      s += `<rect class="bar${j === k % n || j === n - (k % n) ? ' k' : ''}${j === 1 ? ' one' : ''}" x="${10 + (j - 1) * w + 1}" y="${190 - h}" width="${Math.max(2, w - 3)}" height="${h}"/>`;
    }
    s += '<line x1="10" y1="190" x2="210" y2="190" stroke="currentColor" stroke-width="1" opacity="0.4"/>';
    svg.innerHTML = s;
    return svg;
  }

  function words(b, k) {
    const n = b.length, half = Math.floor(n / 2), lines = [];
    for (let j = 1; j <= half; j++) lines.push(`${j}: ${N.F(b, j).toFixed(2)}`);
    return `${b.map((v) => (v ? 'x' : '.')).join('')}; lines ${lines.join(', ')}`;
  }

  let ac = null, src = null;
  function play(b) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { $('say').textContent = 'This browser cannot play sound; the lines are written out above each button.'; return; }
    ac = ac || new AC(); if (ac.state === 'suspended') ac.resume();
    if (src) { try { src.stop(); } catch (e) { /* stopped */ } }
    const rate = ac.sampleRate, slot = 1 / 400, len = Math.floor(1.5 * rate), buf = ac.createBuffer(1, len, rate), d = buf.getChannelData(0);
    const n = b.length, click = Math.round(0.0015 * rate);
    for (let i = 0, t = 0; t < len; i++, t = Math.round(i * slot * rate)) if (b[i % n]) for (let q = 0; q < click && t + q < len; q++) d[t + q] += 0.5 * Math.exp(-q / (click / 3)) * (q % 2 ? -1 : 1);
    src = ac.createBufferSource(); src.buffer = buf; const g = ac.createGain(); g.gain.value = 0.5; src.connect(g).connect(ac.destination); src.start();
  }

  function card(title, b, k, extra) {
    const c = document.createElement('div'); c.className = 'card';
    const h = document.createElement('h3'); h.textContent = title; c.appendChild(h);
    c.appendChild(draw(b, k));
    const p = document.createElement('p'); p.className = 'say'; p.textContent = words(b, k); c.appendChild(p);
    const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = 'Play it as a note';
    btn.setAttribute('aria-label', `Play ${title} as a note`);
    btn.addEventListener('click', () => { play(b); $('say').textContent = `Playing ${title}: ${b.map((v) => (v ? 'x' : '.')).join('')} on a loop, 400 steps a second.`; });
    c.appendChild(btn);
    if (extra) c.appendChild(extra);
    return c;
  }

  function update() {
    let n = Number($('n').value), k = Number($('k').value);
    if (k >= n) { k = n - 1; $('k').value = k; }
    $('kOut').textContent = k; $('nOut').textContent = n;
    if (!other || other.length !== n || other.reduce((a, v) => a + v, 0) !== k) other = randomPattern(k, n);
    const e = N.euclid(k, n), r = N.run(k, n);
    const trio = $('trio'); trio.textContent = '';
    trio.appendChild(card('Evenest spread (Euclid)', e, k));
    trio.appendChild(card('One run', r, k));
    const again = document.createElement('button'); again.type = 'button'; again.textContent = 'Another random one';
    again.addEventListener('click', () => { other = randomPattern(k, n); update(); });
    trio.appendChild(card('A random one', other, k, again));
    const lk = (b) => N.F(b, k), l1 = (b) => N.F(b, 1);
    $('say').textContent = `Line ${k}: evenest ${lk(e).toFixed(2)}, run ${lk(r).toFixed(2)}, random ${lk(other).toFixed(2)}. Line 1: evenest ${l1(e).toFixed(2)}, run ${l1(r).toFixed(2)}, random ${l1(other).toFixed(2)}.`;
  }
  $('k').addEventListener('input', update);
  $('n').addEventListener('input', update);
  update();
})();
