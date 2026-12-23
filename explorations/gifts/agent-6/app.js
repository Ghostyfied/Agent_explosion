// Bottle Band: the page (agent-6). The physics is in bottle.js.
'use strict';
(function () {
  const B = window.Bottle;
  const $ = (id) => document.getElementById(id);
  const FIELDS = ['volumeMl', 'bodyDiameterMm', 'neckLengthMm', 'neckDiameterMm'];
  let current = null; // the latest plan
  let last = 0; // the last bottle played

  // ---------------------------------------------------------------- sound
  let ac = null, out = null;
  function audio() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    out = ac.createGain();
    out.gain.value = volume();
    const limiter = ac.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.ratio.value = 12;
    out.connect(limiter).connect(ac.destination);
    return ac;
  }
  const volume = () => (Number($('vol').value) / 100) ** 2 * 0.9;

  let noiseBuf = null;
  function noise() {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ac.createBufferSource();
    s.buffer = noiseBuf; s.loop = true;
    return s;
  }

  // A blown bottle: breath noise rung through a narrow band at the note, plus
  // the note itself, a little breath on top. Returns a stop function.
  function voice(f, seconds) {
    if (!audio()) return () => {};
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime;
    const g = ac.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + 0.07);
    g.connect(out);
    const n = noise();
    const band = ac.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = f; band.Q.value = 15;
    const bandGain = ac.createGain(); bandGain.gain.value = 6;
    n.connect(band).connect(bandGain).connect(g);
    const breath = ac.createBiquadFilter(); breath.type = 'highpass'; breath.frequency.value = 1500;
    const breathGain = ac.createGain(); breathGain.gain.value = 0.025;
    n.connect(breath).connect(breathGain).connect(g);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const og = ac.createGain(); og.gain.value = 0.5;
    o.connect(og).connect(g);
    const vib = ac.createOscillator(); vib.frequency.value = 4.5;
    const vibG = ac.createGain(); vibG.gain.value = f * 0.002;
    vib.connect(vibG).connect(o.frequency);
    n.start(t); o.start(t); vib.start(t);
    let stopped = false;
    const stop = () => {
      if (stopped) return; stopped = true;
      const e = ac.currentTime;
      g.gain.cancelScheduledValues(e);
      g.gain.setValueAtTime(g.gain.value, e);
      g.gain.linearRampToValueAtTime(0, e + 0.12);
      for (const s of [n, o, vib]) s.stop(e + 0.15);
    };
    if (seconds) setTimeout(stop, seconds * 1000);
    return stop;
  }

  // ---------------------------------------------------------------- drawing
  const SVGNS = 'http://www.w3.org/2000/svg';
  function bottleSvg(fraction) {
    // body from y=80 to y=196 (116 high), shoulder 60..80, neck 8..60
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('viewBox', '0 0 60 200');
    svg.setAttribute('aria-hidden', 'true');
    const top = 196 - 116 * Math.max(0, Math.min(1, fraction));
    const clipId = `c${Math.random().toString(36).slice(2, 8)}`;
    const path = 'M22 6 L38 6 L38 58 C38 70 54 72 54 86 L54 190 Q54 197 47 197 L13 197 Q6 197 6 190 L6 86 C6 72 22 70 22 58 Z';
    svg.innerHTML = `<defs><clipPath id="${clipId}"><path d="${path}"/></clipPath></defs>
      <g clip-path="url(#${clipId})"><rect class="water" x="0" y="${top}" width="60" height="${200 - top}"/>
      <rect class="surface" x="0" y="${top}" width="60" height="2.5"/></g>
      <path class="glass" d="${path}"/>`;
    return svg;
  }

  function fmt(x, d = 0) { return x.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  function readBottle() {
    const b = {};
    for (const k of FIELDS) b[k] = Number($(k).value);
    return b;
  }

  function render() {
    let p;
    try {
      p = B.plan(readBottle(), $('scale').value, $('key').value === '' ? null : Number($('key').value));
    } catch (e) {
      const words = { volumeMl: 'the volume', bodyDiameterMm: "the body's width", neckLengthMm: "the neck's length", neckDiameterMm: "the neck's width" };
      const what = Object.keys(words).find((k) => e.message.startsWith(k));
      $('status').textContent = what ? `Those measurements don't make a bottle yet: ${words[what]} needs to be a number above zero.` : `Those measurements don't make a bottle yet: ${e.message}.`;
      return;
    }
    current = p;
    if (last >= p.bottles.length) last = 0;
    const shelf = $('shelf');
    shelf.textContent = '';
    p.bottles.forEach((x, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `bottle${x.reliable ? '' : ' bad'}`;
      btn.dataset.i = i;
      btn.setAttribute('aria-label', `Bottle ${i + 1}: ${x.name}, water to ${fmt(x.heightCm, 1)} centimetres${x.reliable ? '' : ', nearly full: tune this one by ear'}`);
      btn.appendChild(bottleSvg(x.heightCm / p.bodyHeightCm));
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = x.name;
      const mk = document.createElement('span'); mk.className = 'mk'; mk.textContent = `${fmt(x.heightCm, 1)} cm${x.reliable ? '' : ' ⚠'}`;
      btn.append(nm, mk);
      btn.addEventListener('click', () => play(i));
      shelf.appendChild(btn);
    });
    const tbody = $('rows');
    tbody.textContent = '';
    p.bottles.forEach((x, i) => {
      const tr = document.createElement('tr');
      const cells = [String(i + 1), `${x.name} (${fmt(x.hz)} Hz)`, fmt(Math.max(0, x.waterMl)), fmt(Math.max(0, x.heightCm), 1)];
      cells.forEach((c, j) => { const td = document.createElement('td'); td.textContent = c; if (j > 1) td.className = 'num'; tr.appendChild(td); });
      if (!x.reliable) tr.cells[1].textContent += ' — nearly full: by ear';
      tbody.appendChild(tr);
    });
    const tune = B.TUNES[$('scale').value];
    $('tune').textContent = `Play a tune: ${tune.name}`;
    $('tableIntro').textContent = `For ${p.bottles.length} bottles like this, empty each plays about ${fmt(p.emptyHz)} Hz (near ${p.emptyName}). Fill them, from the bottom of the inside:`;
    $('emptyNote').textContent = `Empty, these bottles play about ${fmt(p.emptyHz)} Hz, near ${p.emptyName}. The band starts on ${p.bottles[0].name}.`;
    holdOff();
    $('hold').textContent = `Hold the note of bottle ${last + 1} (${p.bottles[last].name})`;
  }

  function ring(i) {
    const btn = $('shelf').children[i];
    if (!btn) return;
    btn.classList.add('ringing');
    setTimeout(() => btn.classList.remove('ringing'), 280);
  }

  function play(i, seconds = 0.9) {
    if (!current || !current.bottles[i]) return;
    last = i;
    const x = current.bottles[i];
    voice(x.hz, seconds);
    ring(i);
    $('status').textContent = `Bottle ${i + 1}: ${x.name}, ${fmt(x.hz)} Hz, water to ${fmt(x.heightCm, 1)} cm.`;
    $('hold').textContent = `Hold the note of bottle ${i + 1} (${x.name})`;
  }

  // ---------------------------------------------------------------- tune
  let tuneTimers = [];
  function stopTune() { tuneTimers.forEach(clearTimeout); tuneTimers = []; $('tune').setAttribute('aria-pressed', 'false'); }
  function playTune() {
    if (tuneTimers.length) { stopTune(); return; }
    holdOff();
    const notes = B.TUNES[$('scale').value].notes;
    const beat = 0.42;
    $('tune').setAttribute('aria-pressed', 'true');
    notes.forEach((n, k) => {
      tuneTimers.push(setTimeout(() => { if (n >= 0) play(n, beat * 0.92); }, k * beat * 1000));
    });
    tuneTimers.push(setTimeout(stopTune, notes.length * beat * 1000));
  }

  // ---------------------------------------------------------------- hold
  let holdStop = null;
  function holdOff() {
    if (holdStop) { holdStop(); holdStop = null; }
    $('hold').setAttribute('aria-pressed', 'false');
  }
  function toggleHold() {
    if (holdStop) { holdOff(); return; }
    if (!current) return;
    stopTune();
    holdStop = voice(current.bottles[last].hz, 0);
    ring(last);
    $('hold').setAttribute('aria-pressed', 'true');
    $('status').textContent = `Holding ${current.bottles[last].name} (${fmt(current.bottles[last].hz)} Hz). Press again to stop.`;
  }

  // ---------------------------------------------------------------- wiring
  function setPreset() {
    const v = $('preset').value;
    if (v === 'custom') return;
    const b = B.BOTTLES[v];
    for (const k of FIELDS) $(k).value = b[k];
  }
  $('preset').addEventListener('change', () => { setPreset(); render(); });
  for (const k of FIELDS) $(k).addEventListener('input', () => { $('preset').value = 'custom'; render(); });
  $('scale').addEventListener('change', () => { stopTune(); render(); });
  $('key').addEventListener('change', render);
  $('tune').addEventListener('click', playTune);
  $('hold').addEventListener('click', toggleHold);
  $('print').addEventListener('click', () => window.print());
  $('vol').addEventListener('input', () => {
    $('volOut').textContent = `${$('vol').value}%`;
    if (out) out.gain.setTargetAtTime(volume(), ac.currentTime, 0.03);
  });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    const n = Number(e.key);
    if (n >= 1 && current && n <= current.bottles.length) { e.preventDefault(); play(n - 1); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { holdOff(); stopTune(); } });

  setPreset();
  render();
})();
