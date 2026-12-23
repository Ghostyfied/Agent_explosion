// Spin the run (agent-6): the toy.
'use strict';
(function () {
  const S = window.Spin;
  const $ = (id) => document.getElementById(id);
  const SVG = 'http://www.w3.org/2000/svg';
  // a short run of puzzles: the first needs a few tries, then the named rhythms
  const PUZZLES = [[3, 11], [5, 8], [4, 7], [7, 12], [5, 16], [3, 8]];
  let level = 0, wrapped = false;
  let k = PUZZLES[0][0], n = PUZZLES[0][1], u = 1;
  let angles = []; // where each beat is drawn now (in steps, may be fractional while moving)
  let playing = false, step = -1, timer = null, ac = null;

  function targets() { return S.positions(k, n, u); }

  // --- drawing
  const R = 112, C = 150;
  const xy = (pos) => { const a = (2 * Math.PI * pos) / n - Math.PI / 2; return [C + R * Math.cos(a), C + R * Math.sin(a)]; };
  function draw() {
    let s = '';
    for (let t = 0; t < n; t++) { const [x, y] = xy(t); s += `<circle class="dot${t === step ? ' now' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9"/>`; }
    angles.forEach((p, i) => { const [x, y] = xy(p); const hit = playing && Math.round(p) % n === step; s += `<circle class="beat${hit ? ' now' : ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${hit ? 19 : 15}"/><text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}" text-anchor="middle" font-size="13" fill="#fff" font-family="system-ui">${i}</text>`; });
    s += `<text class="hub" x="${C}" y="${C + 12}" text-anchor="middle">× ${u}</text>`;
    $('ring').innerHTML = s;
  }

  // move every beat smoothly to its new spot (the short way round)
  let anim = null;
  function moveTo(goal) {
    const from = angles.slice();
    const to = goal.map((g, i) => { const f = from[i] ?? g; let d = ((g - f) % n + n) % n; if (d > n / 2) d -= n; return f + d; });
    const t0 = performance.now(), dur = 450;
    cancelAnimationFrame(anim);
    const tick = (now) => {
      const q = Math.min(1, (now - t0) / dur), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
      angles = from.map((f, i) => f + (to[i] - f) * e);
      draw();
      if (q < 1) anim = requestAnimationFrame(tick); else { angles = goal.slice(); draw(); }
    };
    anim = requestAnimationFrame(tick);
  }

  function update(animate = true) {
    const b = S.spun(k, n, u), d = S.describe(b);
    $('dial').textContent = `× ${u}`;
    $('kOut').textContent = k; $('nOut').textContent = n;
    $('pat').textContent = b.map((v) => (v ? 'x' : '·')).join('');
    $('meter').style.width = `${Math.round(100 * d.evenness)}%`;
    $('meterLabel').textContent = `how evenly spread: ${Math.round(100 * d.evenness)}%`;
    const m = S.magic(k, n);
    let v;
    if (d.isEven && d.isRun) v = 'With this few beats, bunched and spread are the same.';
    else if (d.isEven) v = `Perfectly even!${d.name ? ' That\'s ' + d.name + '.' : ''}`;
    else if (d.isRun) v = m ? `All bunched up. Tap + to shuffle them. Which setting spreads them out evenly?` : `All bunched up. ${k} and ${n} are both in the ${S.gcd(k, n)} times table, so the beats keep landing on the same few spots: no setting can spread them. Try another number of beats.`;
    else v = 'In between: some gaps are bigger than others.';
    if (wrapped && u === 1) v = `Back to the start (× 1): the dial goes round in a circle too. ${v}`;
    wrapped = false;
    $('verdict').textContent = v;
    const solved = d.isEven && !d.isRun;
    $('next').hidden = !solved;
    if (solved) $('next').textContent = level + 1 < PUZZLES.length ? `Next puzzle: ${PUZZLES[level + 1][0]} beats in ${PUZZLES[level + 1][1]} ▶` : 'Start the puzzles again ▶';
    if (animate) moveTo(targets()); else { angles = targets(); draw(); }
  }

  // --- the dial: only numbers that share no factor with the steps (others would stack beats on top of each other)
  function turn(dir) {
    const us = S.units(n); let i = us.indexOf(u); if (i < 0) i = 0;
    u = us[(i + dir + us.length) % us.length];
    wrapped = u === 1;
    update();
  }
  $('up').addEventListener('click', () => turn(1));
  $('down').addEventListener('click', () => turn(-1));
  $('ring').addEventListener('click', () => turn(1)); // the circle itself is the biggest dial
  $('ring').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); turn(1); } });
  function resize(dk, dn) {
    const nn = Math.min(16, Math.max(3, n + dn)), kk = Math.min(nn - 1, Math.max(1, k + dk));
    n = nn; k = kk; u = 1; update(false);
  }
  $('next').addEventListener('click', () => { level = (level + 1) % PUZZLES.length; [k, n] = PUZZLES[level]; u = 1; update(false); $('up').focus(); });
  $('kUp').addEventListener('click', () => resize(1, 0));
  $('kDown').addEventListener('click', () => resize(-1, 0));
  $('nUp').addEventListener('click', () => resize(0, 1));
  $('nDown').addEventListener('click', () => resize(0, -1));

  // --- sound (only after a tap)
  function click(accent) {
    if (!ac) return;
    const t = ac.currentTime, len = Math.floor(ac.sampleRate * 0.08);
    const buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ac.sampleRate * 0.012));
    const src = ac.createBufferSource(); src.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = accent ? 900 : 2400; bp.Q.value = accent ? 6 : 3;
    const g = ac.createGain(); g.gain.value = accent ? 1.4 : 0.18;
    src.connect(bp).connect(g).connect(ac.destination); src.start(t);
  }
  function tick() {
    step = (step + 1) % n;
    const b = S.spun(k, n, u);
    click(!!b[step]);
    draw();
  }
  $('play').addEventListener('click', () => {
    if (!playing) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC && !ac) ac = new AC();
      if (ac && ac.state === 'suspended') ac.resume();
      playing = true; step = -1; timer = setInterval(tick, 190);
      $('play').textContent = '■ Stop'; $('play').setAttribute('aria-pressed', 'true');
    } else {
      playing = false; clearInterval(timer); step = -1; draw();
      $('play').textContent = '▶ Play'; $('play').setAttribute('aria-pressed', 'false');
    }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) $('play').click(); });
  update(false);
})();
