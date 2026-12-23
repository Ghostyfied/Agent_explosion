// A Field Guide to Everyday Sounds: the physics as small functions, and a
// caricature of each sound made live with Web Audio. The physics functions
// are plain JavaScript so the tests (sounds.test.js) can check them in Node.
'use strict';

const C = 343; // speed of sound in air at about 20 °C, m/s

// Helmholtz resonator: f = (c / 2π) √(A / (V · Leq)), Leq = L + 0.3 D
// (the end correction used by Wikipedia's "Helmholtz resonance"; other texts use more).
function helmholtz({ volumeMl, neckDiameterMm, neckLengthMm, c = C }) {
  const D = neckDiameterMm / 1000;
  const A = Math.PI * (D / 2) ** 2;
  const V = volumeMl * 1e-6;
  const L = neckLengthMm / 1000 + 0.3 * D;
  return (c / (2 * Math.PI)) * Math.sqrt(A / (V * L));
}

// Air column closed at the bottom (by water), open at the top: f ≈ c / (4 L).
function quarterWave(airColumnM, c = C) {
  return c / (4 * airColumnM);
}

// French's wineglass relation (f0 / f)² = 1 + k F⁴, F = fill fraction 0..1.
function wineGlass(f0, fill, k = 1.2) {
  return f0 / Math.sqrt(1 + k * fill ** 4);
}

// Magnetostriction stretches the iron twice per cycle of the mains.
// Minnaert: a gas bubble of radius a (m) in water rings at about 3.26 / a Hz.
function minnaert(radiusM) {
  return 3.26 / radiusM;
}

function mainsHum(mainsHz) {
  return 2 * mainsHz;
}

// The kettle's roar, 0..1 in amplitude, by water temperature. Hand-drawn to
// the shape measured by Ondrejčák and Lumnitzer (2014) for one kettle: faint
// crackle at first, loudest at 60-70 °C, more than 10 dB down (amplitude
// x0.3) by 95 °C, and a soft bubbling at the boil.
function kettleLoudness(tempC) {
  if (tempC < 35) return 0;
  if (tempC < 50) return 0.15 * ((tempC - 35) / 15);
  if (tempC < 62) return 0.15 + 0.85 * ((tempC - 50) / 12);
  if (tempC <= 70) return 1;
  if (tempC < 95) return 1 - 0.72 * ((tempC - 70) / 25);
  return 0.28 - 0.08 * Math.min(1, (tempC - 95) / 5);
}

// Note names for the readouts
function noteName(f) {
  const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
  const n = Math.round(12 * Math.log2(f / 440)) + 57; // semitones from C0
  return `${names[((n % 12) + 12) % 12]}${Math.floor(n / 12)}`;
}

// The door and shell sketches (illustrative, not measured; the page says so).
// v: opening speed 0..1. Faster opening, more frequent slips.
function doorSlipRate(v) { return 180 + 520 * v; }
// size: slider 0..100. Bigger shell, lower resonance of its air space.
function shellFreqFor(size) { return 900 - 6.5 * size; }
// The shell's resonant bands, as multiples of its lowest one.
const SHELL_BANDS = [1, 2.3, 3.9];

if (typeof module !== 'undefined') module.exports = { minnaert, helmholtz, quarterWave, wineGlass, mainsHum, kettleLoudness, noteName, doorSlipRate, shellFreqFor, SHELL_BANDS, C };

// ---------------------------------------------------------------------------
// The browser part: one demo plays at a time.
if (typeof document !== 'undefined') {
  let ac = null;
  let stopCurrent = null;
  let currentBtn = null;
  const $ = (id) => document.getElementById(id);
  const fmtHz = (f) => `${f < 100 ? f.toFixed(1) : Math.round(f)} Hz (${noteName(f)})`;

  function audio() {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    if (ac.resume) ac.resume();
    return ac;
  }
  // one volume for every demo: each demo's own level goes through this
  let volume = null;
  let analyser = null;
  function master(gain = 0.2) {
    if (!volume) {
      volume = ac.createGain();
      // a gentle limiter, so the clicky demos (kettle, door) never clip at high volume
      const limiter = ac.createDynamicsCompressor();
      limiter.threshold.value = -6; limiter.knee.value = 3; limiter.ratio.value = 12;
      limiter.attack.value = 0.002; limiter.release.value = 0.1;
      volume.connect(limiter).connect(ac.destination);
      volume = Object.assign(volume, { limiter });
      analyser = ac.createAnalyser(); analyser.fftSize = 8192; analyser.smoothingTimeConstant = 0.6;
      volume.limiter.connect(analyser);
    }
    volume.gain.value = Number($('vol').value) / 50;
    const g = ac.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(gain, ac.currentTime + 0.15);
    g.connect(volume);
    return g;
  }
  $('vol').addEventListener('input', () => { if (volume) volume.gain.setTargetAtTime(Number($('vol').value) / 50, ac.currentTime, 0.05); });
  function noiseBuffer(seconds = 2) {
    const b = ac.createBuffer(1, Math.floor(ac.sampleRate * seconds), ac.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function loopNoise(dest) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer();
    src.loop = true;
    src.connect(dest);
    src.start();
    return src;
  }
  function fadeOut(g, nodes, timers = []) {
    timers.forEach(clearInterval);
    const t = ac.currentTime;
    g.gain.cancelScheduledValues(t);
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.15);
    setTimeout(() => nodes.forEach((n) => { try { n.stop(); } catch (e) { /* already stopped */ } }), 250);
  }
  // a short click of filtered noise at time t: one bubble collapsing, one slip
  function click(dest, t, { freq = 2000, q = 3, len = 0.012, level = 1 } = {}) {
    const src = ac.createBufferSource();
    src.buffer = clickBuf;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    src.connect(f).connect(g).connect(dest);
    src.start(t); src.stop(t + len + 0.01);
  }
  let clickBuf = null;

  const demos = {
    kettle() {
      const g = master(1.6);
      const rumble = ac.createBiquadFilter(); rumble.type = 'lowpass'; rumble.frequency.value = 300;
      const rg = ac.createGain(); rg.gain.value = 0;
      rumble.connect(rg).connect(g);
      const n = loopNoise(rumble);
      const timer = setInterval(() => {
        const T = Number($('kettleT').value);
        const loud = kettleLoudness(T);
        rg.gain.setTargetAtTime(T >= 95 ? 0.45 : 0.05 + 0.1 * loud, ac.currentTime, 0.2);
        // implosions per 50 ms tick: many and sharp while subcooled, few near the boil
        const count = Math.round(loud * 40);
        for (let i = 0; i < count; i++) click(g, ac.currentTime + Math.random() * 0.05, { freq: 800 + Math.random() * 3000, len: 0.006 + Math.random() * 0.01, level: 0.3 + Math.random() * 0.5 });
        // a boiling kettle: big bubbles bursting at the surface, soft and low
        if (T >= 90) for (let i = 0; i < (T >= 95 ? 3 : 1); i++) click(g, ac.currentTime + Math.random() * 0.05, { freq: 300 + Math.random() * 300, q: 1, len: 0.04, level: 0.25 });
      }, 50);
      return () => fadeOut(g, [n], [timer]);
    },
    whistle() {
      const g = master(0.38);
      // the fixed Helmholtz tone at low flow
      const hz = ac.createOscillator(); hz.type = 'sine'; hz.frequency.value = 880;
      const hg = ac.createGain(); hg.gain.value = 0; hz.connect(hg).connect(g); hz.start();
      // the vortex whistle: a tone that climbs with flow, roughened by breathy noise
      const vt = ac.createOscillator(); vt.type = 'sine';
      const vg = ac.createGain(); vg.gain.value = 0; vt.connect(vg).connect(g); vt.start();
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 25;
      const ng = ac.createGain(); ng.gain.value = 0;
      const n = loopNoise(bp); bp.connect(ng).connect(g);
      const breath = ac.createBiquadFilter(); breath.type = 'highpass'; breath.frequency.value = 1500;
      const bg = ac.createGain(); bg.gain.value = 0; const n2 = loopNoise(breath); breath.connect(bg).connect(g);
      const timer = setInterval(() => {
        const flow = Number($('whistleF').value) / 100;
        const t = ac.currentTime;
        const vortex = flow > 0.45;
        hg.gain.setTargetAtTime(flow > 0.05 && flow < 0.6 ? 0.25 * Math.min(1, flow / 0.2) : 0, t, 0.1);
        const f = 1500 + 2200 * Math.max(0, flow - 0.45) / 0.55;
        vt.frequency.setTargetAtTime(f, t, 0.1); bp.frequency.setTargetAtTime(f, t, 0.1);
        vg.gain.setTargetAtTime(vortex ? 0.35 * Math.min(1, (flow - 0.45) / 0.15) : 0, t, 0.08);
        ng.gain.setTargetAtTime(vortex ? 1.2 : 0, t, 0.08);
        bg.gain.setTargetAtTime(0.08 * flow, t, 0.1);
      }, 60);
      return () => fadeOut(g, [hz, vt, n, n2], [timer]);
    },
    door() {
      const g = master(0.58);
      // the door rings at its own resonances; the slips are what keep hitting it
      const body = ac.createBiquadFilter(); body.type = 'bandpass'; body.frequency.value = 1100; body.Q.value = 6;
      const boost = ac.createGain(); boost.gain.value = 10; // a 4 ms click through a narrow filter is quiet; bring it up to the others
      body.connect(boost).connect(g);
      let next = ac.currentTime;
      const timer = setInterval(() => {
        const v = Number($('doorV').value) / 100;
        if (v < 0.03 || v > 0.92) { next = ac.currentTime; return; } // still, or (a guess) too fast to stick
        const rate = doorSlipRate(v); // slips per second in this sketch
        const jitter = 0.08; // real stick-slip is not a perfect clock
        while (next < ac.currentTime + 0.08) {
          next = Math.max(next, ac.currentTime);
          click(body, next, { freq: 1600, q: 1, len: 0.004, level: 1 });
          next += (1 / rate) * (1 + (Math.random() - 0.5) * jitter);
        }
      }, 40);
      return () => fadeOut(g, [], [timer]);
    },
    fridge() {
      const g = master(0.15);
      const mains = Number($('fridgeM').value);
      const f0 = mainsHum(mains);
      const nodes = [];
      // twice-mains hum and its overtones, falling off
      [[1, 0.5], [2, 0.25], [3, 0.12], [4, 0.08], [6, 0.04]].forEach(([h, a]) => {
        const o = ac.createOscillator(); o.frequency.value = f0 * h;
        const og = ac.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(); nodes.push(o);
      });
      // the fan: soft broadband air
      const fan = ac.createBiquadFilter(); fan.type = 'lowpass'; fan.frequency.value = 600;
      const fg = ac.createGain(); fg.gain.value = 0.15; nodes.push(loopNoise(fan)); fan.connect(fg).connect(g);
      // gurgles (refrigerant in the pipes) and ticks (parts expanding)
      const timer = setInterval(() => {
        if (!$('fridgeG').checked) return;
        const t = ac.currentTime;
        if (Math.random() < 0.25) for (let i = 0; i < 6; i++) click(g, t + i * 0.03 + Math.random() * 0.02, { freq: 300 + Math.random() * 500, q: 8, len: 0.05, level: 0.4 });
        if (Math.random() < 0.08) click(g, t, { freq: 3500, q: 2, len: 0.008, level: 0.9 });
      }, 300);
      return () => fadeOut(g, nodes, [timer]);
    },
    bottle() {
      const g = master(0.15);
      const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = bottleFreq();
      const og = ac.createGain(); og.gain.value = 0.6; o.connect(og).connect(g); o.start();
      // breath across the mouth: noise filtered around the resonance
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 12; bp.frequency.value = bottleFreq();
      const ng = ac.createGain(); ng.gain.value = 2.5;
      const n = loopNoise(bp); bp.connect(ng).connect(g);
      const air = ac.createBiquadFilter(); air.type = 'highpass'; air.frequency.value = 2000;
      const ag = ac.createGain(); ag.gain.value = 0.05; const n2 = loopNoise(air); air.connect(ag).connect(g);
      const timer = setInterval(() => {
        const f = bottleFreq();
        o.frequency.setTargetAtTime(f, ac.currentTime, 0.05);
        bp.frequency.setTargetAtTime(f, ac.currentTime, 0.05);
      }, 60);
      return () => fadeOut(g, [o, n, n2], [timer]);
    },
    filling() {
      const g = master(0.62);
      const H = Number($('fillH').value) / 100; // bottle height in m
      const pour = ac.createBiquadFilter(); pour.type = 'bandpass'; pour.Q.value = 18;
      const pg = ac.createGain(); pg.gain.value = 3;
      const n = loopNoise(pour); pour.connect(pg).connect(g);
      const splash = ac.createBiquadFilter(); splash.type = 'highpass'; splash.frequency.value = 1200;
      const sg = ac.createGain(); sg.gain.value = 0.12; const n2 = loopNoise(splash); splash.connect(sg).connect(g);
      const start = ac.currentTime;
      const seconds = 7;
      const timer = setInterval(() => {
        const frac = Math.min(0.93, (ac.currentTime - start) / seconds); // how full
        const air = H * (1 - frac);
        const f = quarterWave(air);
        fillingF = f;
        pour.frequency.setTargetAtTime(f, ac.currentTime, 0.03);
        $('fillR').textContent = `${Math.round(frac * 100)}% full: ${Math.round(air * 100)} cm of air, about ${fmtHz(f)}`;
        if (frac >= 0.93) { stop(); }
      }, 50);
      return () => fadeOut(g, [n, n2], [timer]);
    },
    glass() {
      const g = master(0.14);
      const nodes = [];
      // the bowl's mode, with a slight beat between its two near-twin modes,
      // kept ringing by the finger's stick-slip (noise pulses at the same rate)
      const o1 = ac.createOscillator(); const o2 = ac.createOscillator();
      o1.type = o2.type = 'sine';
      o1.frequency.value = glassFreq(); o2.frequency.value = glassFreq() + 1.7;
      const g1 = ac.createGain(); g1.gain.value = 0.5; const g2 = ac.createGain(); g2.gain.value = 0.35;
      o1.connect(g1).connect(g); o2.connect(g2).connect(g);
      const h = ac.createOscillator(); h.type = 'sine'; const hg = ac.createGain(); hg.gain.value = 0.06; h.connect(hg).connect(g);
      [o1, o2, h].forEach((o) => { o.start(); nodes.push(o); });
      const timer = setInterval(() => {
        const f = glassFreq();
        o1.frequency.setTargetAtTime(f, ac.currentTime, 0.08);
        o2.frequency.setTargetAtTime(f + 1.7, ac.currentTime, 0.08);
        h.frequency.setTargetAtTime(f * 2.7, ac.currentTime, 0.08);
      }, 60);
      return () => fadeOut(g, nodes, [timer]);
    },
    pouring() {
      // the bubble hypothesis made audible: each entrained bubble rings briefly
      // at its Minnaert frequency; cold water, many small bubbles; hot, fewer, larger
      const g = master(1.1);
      const stream = ac.createBiquadFilter(); stream.type = 'bandpass'; stream.frequency.value = 900; stream.Q.value = 0.7;
      const sg = ac.createGain(); sg.gain.value = 0.15; const n = loopNoise(stream); stream.connect(sg).connect(g);
      const ping = (t, f, len, level) => {
        const o = ac.createOscillator(); o.type = 'sine';
        o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 1.15, t + len); // a bubble's pitch rises as it nears the surface
        const og = ac.createGain(); og.gain.setValueAtTime(level, t); og.gain.exponentialRampToValueAtTime(0.0001, t + len);
        o.connect(og).connect(g); o.start(t); o.stop(t + len + 0.01);
      };
      const timer = setInterval(() => {
        const hot = $('pourT').value === 'hot';
        const count = hot ? 3 : 8;
        for (let i = 0; i < count; i++) {
          const diameterMm = hot ? 5 + Math.random() * 5 : 1 + Math.random();
          const f = minnaert(diameterMm / 2000);
          ping(ac.currentTime + Math.random() * 0.1, f, hot ? 0.06 : 0.025, hot ? 0.35 : 0.18);
        }
      }, 100);
      return () => fadeOut(g, [n], [timer]);
    },
    voice() {
      // a sung 'aah': a buzzy source (the vocal folds) through three formant
      // filters (the mouth and throat), with an optional low-frequency boost
      // standing in for the bone path
      const g = master(0.13);
      const src = ac.createOscillator(); src.type = 'sawtooth'; src.frequency.value = 120;
      const vib = ac.createOscillator(); vib.frequency.value = 5; const vg = ac.createGain(); vg.gain.value = 1.5; vib.connect(vg).connect(src.frequency);
      const bone = ac.createBiquadFilter(); bone.type = 'lowshelf'; bone.frequency.value = 400;
      bone.gain.value = $('voiceP').value === 'head' ? 10 : 0;
      const mix = ac.createGain(); mix.gain.value = 0.6;
      [[730, 8, 1], [1090, 10, 0.5], [2440, 12, 0.25]].forEach(([f, q, a]) => {
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q;
        const bg = ac.createGain(); bg.gain.value = a * 6;
        src.connect(bp).connect(bg).connect(mix);
      });
      // the fundamental itself, which the bone path carries strongly
      const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 300;
      const lg = ac.createGain(); lg.gain.value = 0.5; src.connect(low).connect(lg).connect(mix);
      mix.connect(bone).connect(g);
      src.start(); vib.start();
      const timer = setInterval(() => { bone.gain.setTargetAtTime($('voiceP').value === 'head' ? 10 : 0, ac.currentTime, 0.05); }, 80);
      return () => fadeOut(g, [src, vib], [timer]);
    },
    shell() {
      // the room's noise, coloured by the shell's air space: a few resonant bands
      const g = master(1.25);
      const room = ac.createGain();
      const n = loopNoise(room);
      const low = ac.createBiquadFilter(); low.type = 'lowpass'; low.frequency.value = 4000; room.connect(low);
      const bands = SHELL_BANDS.map((m, i) => {
        const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 9 - i * 2;
        const bg = ac.createGain(); bg.gain.value = [2.2, 1.1, 0.6][i];
        low.connect(b).connect(bg).connect(g);
        return [b, m];
      });
      // a little of the unfiltered room, as heard round the edge of the shell
      const leak = ac.createGain(); leak.gain.value = 0.04; low.connect(leak).connect(g);
      let swell = 0;
      const timer = setInterval(() => {
        const f = shellFreq();
        bands.forEach(([b, m]) => b.frequency.setTargetAtTime(f * m, ac.currentTime, 0.1));
        // the room's noise drifts a little, so the 'surf' rises and falls
        swell += 0.06;
        const level = Number($('shellR').value) * (0.75 + 0.25 * Math.sin(swell) * Math.sin(swell * 0.37));
        room.gain.setTargetAtTime(level, ac.currentTime, 0.3);
      }, 80);
      return () => fadeOut(g, [n], [timer]);
    },
  };

  function shellFreq() {
    return shellFreqFor(Number($('shellS').value));
  }
  function bottleFreq() {
    return helmholtz({ volumeMl: Number($('botV').value), neckDiameterMm: Number($('botD').value), neckLengthMm: Number($('botL').value) });
  }
  function glassFreq() {
    return wineGlass(660, Number($('glassW').value) / 100);
  }

  // a live spectrum under the playing demo: 50 Hz to 10 kHz on a log scale,
  // with a gold mark where the page's formula says the note should be
  let canvas = null, raf = 0;
  let fillingF = 300; // the filling bottle's current predicted note, updated as it fills
  const predicted = {
    bottle: () => bottleFreq(),
    glass: () => glassFreq(),
    fridge: () => mainsHum(Number($('fridgeM').value)),
    shell: () => shellFreq(),
    filling: () => fillingF,
    voice: () => 120,
  };
  function drawSpectrum(demo) {
    const c = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const data = new Float32Array(analyser.frequencyBinCount);
    const fx = (f) => (Math.log10(f / 50) / Math.log10(10000 / 50)) * W;
    const ink = getComputedStyle(document.body).color;
    const frame = () => {
      analyser.getFloatFrequencyData(data);
      c.clearRect(0, 0, W, H);
      c.fillStyle = ink; c.globalAlpha = 0.75;
      const binHz = ac.sampleRate / analyser.fftSize;
      for (let x = 0; x < W; x++) {
        const f = 50 * Math.pow(10000 / 50, x / W);
        const db = data[Math.min(data.length - 1, Math.round(f / binHz))];
        const h = Math.max(0, Math.min(1, (db + 110) / 80)) * (H - 14);
        c.fillRect(x, H - 14 - h, 1, h);
      }
      c.globalAlpha = 1; c.font = '10px Georgia, serif'; c.fillStyle = ink;
      [100, 1000, 10000].forEach((f) => c.fillText(f >= 1000 ? f / 1000 + ' kHz' : f + ' Hz', Math.min(W - 34, fx(f) + 2), H - 2));
      if (predicted[demo]) {
        const x = fx(predicted[demo]());
        c.fillStyle = '#c08a1e'; c.fillRect(x - 1, 0, 2, H - 14);
      }
      raf = requestAnimationFrame(frame);
    };
    frame();
  }

  function stop() {
    cancelAnimationFrame(raf);
    if (canvas) { canvas.remove(); canvas = null; }
    if (stopCurrent) stopCurrent();
    stopCurrent = null;
    if (currentBtn) { currentBtn.classList.remove('on'); currentBtn.textContent = currentBtn.dataset.label; if (currentBtn.dataset.aria) currentBtn.setAttribute('aria-label', currentBtn.dataset.aria); }
    currentBtn = null;
  }
  document.querySelectorAll('[data-demo]').forEach((b) => {
    b.dataset.label = b.textContent;
    b.addEventListener('click', () => {
      const was = currentBtn === b;
      stop();
      if (was) return;
      try {
        audio();
        if (!clickBuf) { clickBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.06), ac.sampleRate); const d = clickBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        stopCurrent = demos[b.dataset.demo]();
        if (analyser) {
          canvas = document.createElement('canvas');
          canvas.className = 'spectrum'; canvas.width = 600; canvas.height = 90;
          canvas.setAttribute('aria-label', 'live spectrum of the sound, 50 Hz to 10 kHz');
          canvas.setAttribute('role', 'img');
          b.closest('.demo').appendChild(canvas);
          drawSpectrum(b.dataset.demo);
        }
        currentBtn = b; b.classList.add('on'); b.textContent = 'Stop';
        if (b.dataset.aria === undefined) b.dataset.aria = b.getAttribute('aria-label') || '';
        if (b.dataset.aria) b.setAttribute('aria-label', b.dataset.aria.replace(/^Play:/, 'Stop:'));
      } catch (e) {
        b.textContent = 'No sound here';
        b.setAttribute('aria-label', 'No sound in this browser: ' + (b.getAttribute('aria-label') || '').replace(/^(Play|Stop): /, ''));
      }
    });
  });

  // the readouts, live as the sliders move
  const readouts = {
    kettle() {
      const T = Number($('kettleT').value);
      $('kettleTo').textContent = `${T} °C`;
      // the curve the demo plays, 20 to 100 °C, in decibels below its peak (down to -30 dB)
      const svg = $('kettleChart');
      const x = (t) => 70 + ((t - 20) / 80) * 500;
      const y = (t) => { const a = kettleLoudness(t); const db = a > 0 ? Math.max(-30, 20 * Math.log10(a)) : -30; return 10 + (-db / 30) * 85; };
      let d = '';
      for (let t = 20; t <= 100; t += 0.5) d += (d ? ' L' : 'M') + x(t).toFixed(1) + ',' + y(t).toFixed(1);
      svg.innerHTML = '<line class="axis" x1="70" y1="95" x2="570" y2="95"/>'
        + [20, 40, 60, 80, 100].map((t) => '<text x="' + x(t) + '" y="112" text-anchor="middle">' + t + ' °C</text>').join('')
        + '<text x="0" y="14">peak</text><text x="0" y="92">−30 dB</text>'
        + '<path d="' + d + '"/>'
        + '<line x1="' + x(T) + '" y1="5" x2="' + x(T) + '" y2="95"/>';
      $('kettleR').textContent = T < 35 ? 'Quiet: the element is not yet hot enough to boil the water touching it.'
        : T < 50 ? 'A faint, sporadic crackle: the first tiny bubbles on the element.'
        : T <= 70 ? 'The loud wheeze: bubbles let go of the element and implode in the cooler water above.'
        : T < 95 ? 'Quieter now: the water above is warm enough that more bubbles survive to the surface.'
        : 'Near the boil: big bubbles reach the surface and burst there, a soft deep bubbling.';
    },
    whistle() {
      const flow = Number($('whistleF').value) / 100;
      $('whistleFo').textContent = flow < 0.05 ? 'none' : flow < 0.45 ? 'gentle' : 'strong';
      $('whistleR').textContent = flow < 0.05 ? 'No steam yet.' : flow < 0.45 ? 'Slow steam: the whistle works as a Helmholtz resonator, one fixed note.'
        : flow < 0.6 ? 'Both at once: the fixed note and the first vortex whistle.' : 'Fast steam: vortices shed at the second hole, a loud whistle that rises with the flow.';
    },
    door() {
      const v = Number($('doorV').value) / 100;
      $('doorVo').textContent = v < 0.03 ? 'still' : v < 0.3 ? 'slowly' : v < 0.92 ? 'briskly' : 'fast';
      $('doorR').textContent = v < 0.03 ? 'Not moving: stuck.' : v <= 0.92 ? `About ${Math.round(doorSlipRate(v))} stick-slip cycles a second in this sketch.` : 'Steady sliding: in this sketch the hinge no longer sticks (unmeasured for real doors).';
    },
    fridge() {
      const m = Number($('fridgeM').value);
      $('fridgeR').textContent = `${m} Hz mains: hum at ${mainsHum(m)} Hz, plus overtones at ${mainsHum(m) * 2}, ${mainsHum(m) * 3} Hz…`;
    },
    bottle() {
      $('botVo').textContent = `${$('botV').value} ml`;
      $('botDo').textContent = `${$('botD').value} mm`;
      $('botLo').textContent = `${$('botL').value} mm`;
      $('botR').textContent = `Helmholtz note: ${fmtHz(bottleFreq())}`;
    },
    filling() {
      const H = Number($('fillH').value) / 100;
      $('fillHo').textContent = `${Math.round(H * 100)} cm`;
      if (!(currentBtn && currentBtn.dataset.demo === 'filling')) $('fillR').textContent = `Empty, the air column sings at about ${fmtHz(quarterWave(H))}; it climbs as the bottle fills.`;
    },
    pouring() {
      const hot = $('pourT').value === 'hot';
      $('pourR').textContent = hot
        ? `Hot: fewer bubbles, 5 to 10 mm across, ringing at about ${Math.round(minnaert(0.005))} Hz to ${(minnaert(0.0025) / 1000).toFixed(1)} kHz: lower and duller (the bubble hypothesis; sizes as reported in press coverage).`
        : `Cold: many small bubbles, 1 to 2 mm across, ringing at about ${(minnaert(0.001) / 1000).toFixed(1)} to ${(minnaert(0.0005) / 1000).toFixed(1)} kHz: brighter.`;
    },
    voice() {
      $('voiceR').textContent = $('voiceP').value === 'head'
        ? 'Air and bone together: the lows are boosted (here by 10 dB below about 400 Hz, an illustration).'
        : 'Air only, as a microphone hears it: the same voice with less bass.';
    },
    shell() {
      const sz = Number($('shellS').value);
      $('shellSo').textContent = sz < 33 ? 'small' : sz < 66 ? 'medium' : 'large';
      const room = Number($('shellR').value);
      $('shellRo').textContent = room === 0 ? 'Silence in, silence out: with no sound in the room there is no sea.' : `The shell's air rings around ${Math.round(shellFreq())} Hz and amplifies that band of the room's noise.`;
    },
    glass() {
      const w = Number($('glassW').value);
      const svg = $('glassChart');
      const x = (F) => 70 + F * 500;
      const fmin = wineGlass(660, 1);
      const y = (F) => 10 + ((660 - wineGlass(660, F)) / (660 - fmin)) * 85;
      let d = '';
      for (let F = 0; F <= 1.0001; F += 0.01) d += (d ? ' L' : 'M') + x(F).toFixed(1) + ',' + y(F).toFixed(1);
      svg.innerHTML = '<line class="axis" x1="70" y1="95" x2="570" y2="95"/>'
        + [0, 0.25, 0.5, 0.75, 1].map((F) => '<text x="' + x(F) + '" y="112" text-anchor="middle">' + (F === 0 ? 'empty' : F === 1 ? 'full' : Math.round(F * 100) + '%') + '</text>').join('')
        + '<text x="0" y="14">' + 660 + ' Hz</text><text x="0" y="92">' + Math.round(fmin) + ' Hz</text>'
        + '<path d="' + d + '"/>'
        + '<line x1="' + x(w / 100) + '" y1="5" x2="' + x(w / 100) + '" y2="95"/>';
      $('glassWo').textContent = `${w}% full`;
      $('glassR').textContent = `About ${fmtHz(glassFreq())} (empty: ${fmtHz(660)})`;
    },
  };
  const ids = { kettle: ['kettleT'], whistle: ['whistleF'], door: ['doorV'], fridge: ['fridgeM'], bottle: ['botV', 'botD', 'botL'], filling: ['fillH'], glass: ['glassW'], shell: ['shellS', 'shellR'], pouring: ['pourT'], voice: ['voiceP'] };
  for (const [k, list] of Object.entries(ids)) {
    list.forEach((id) => $(id).addEventListener('input', readouts[k]));
    readouts[k]();
  }
  // a first sound near the top of the page (a visitor's first 30 seconds): play the bottle where it is
  const quick = document.getElementById('quick');
  if (quick) quick.addEventListener('click', () => {
    const b = document.querySelector('button[data-demo="bottle"]');
    if (!b) return;
    b.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (b !== currentBtn) b.click();
  });
  // a new mains choice needs the fridge restarted to retune
  $('fridgeM').addEventListener('change', () => { if (currentBtn && currentBtn.dataset.demo === 'fridge') { const b = currentBtn; stop(); b.click(); } });
}
