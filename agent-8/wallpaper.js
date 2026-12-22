// wallpaper.js: Murmur as a live desktop wallpaper (murmur.html#wallpaper).
// Only the sky and the birds: no text, no controls, no sound. The local clock
// drives a day: the flock rises from the reeds and disperses at dawn, murmurates
// through the day, and roosts into the reeds at dusk; at night it sleeps there,
// and the next dawn it rises again. The mouse pointer is the falcon while it
// moves; when it rests, the falcon hunts on its own. About 30 frames a second,
// much less at night, and nothing at all while the page is hidden.
//
// Options after #wallpaper: &seed=N (the same flock each time), &birds=N
// (50 to 3000; default about 1,050 at 1920x1080, scaled with the screen),
// &time=HH:MM (pin the time of day: sky and flock stay there, e.g. 19:30 for
// permanent dusk), &cycle=M (a whole day in M minutes, from the local time now,
// or from &time if both are given).
'use strict';
(() => {
  if (!document.documentElement.classList.contains('wallpaper')) return; // the normal page
  const { createFlock, step, P } = Murmur;
  const params = new URLSearchParams(location.hash.slice(1).replace(/^wallpaper&?/, ''));
  const num = (k, lo, hi) => { const v = Number(params.get(k)); return params.has(k) && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null; };
  const fixedSeed = num('seed', 0, 4294967295);
  // Without &seed, a new flock each dawn (the date picks it); with &seed=N, always the same one.
  const seedNow = () => (fixedSeed != null ? fixedSeed : (Math.floor(Date.now() / 864e5) * 7919) >>> 0);
  // Time of day. Default: the local clock. &time=HH:MM pins it (e.g. 19:30 for permanent dusk);
  // &cycle=M runs a whole day in M minutes, starting from the local time now (or from &time).
  const pinned = (() => { const m = /^(\d{1,2}):(\d{2})$/.exec(params.get('time') || ''); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] + +m[2] / 60 : num('hour', 0, 24); })();
  const cycleMin = num('cycle', 0.1, 1440);
  const startReal = Date.now();
  const clockHour = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; };
  const startHour = clockHour();
  const hourNow = () => {
    if (cycleMin != null) return ((pinned ?? startHour) + ((Date.now() - startReal) / 60000 / cycleMin) * 24) % 24;
    if (pinned != null) return pinned;
    return clockHour();
  };
  // The day's shape: dawn 6:00-7:30, day until 18:00, a sunset sky from 18:00, roosting from 19:00, night from 20:00.
  const DAWN = 6, DAY = 7.5, DUSK = 18, ROOST = 19, NIGHT = 20;
  const phaseAt = (h) => (h >= DAWN && h < DAY ? 'dawn' : h >= DAY && h < DUSK ? 'day' : h >= DUSK && h < NIGHT ? 'dusk' : 'night');

  // Sky colours through the day: [hour, top, middle, horizon]. Interpolated, and wrapped round midnight.
  const SKY = [
    [0, '#06070f', '#0b0d1c', '#151a2e'], [5, '#07081a', '#141633', '#2a2540'],
    [6.2, '#2a2340', '#7a4a6b', '#f2a65a'], [7.5, '#5d7fb3', '#a9bfd6', '#f3d9b4'],
    [12, '#4f86c6', '#8fb7de', '#cfe0ee'], [16.5, '#5a80b5', '#a7b9d2', '#ecd6b5'],
    [18.2, '#2a2340', '#7a4a6b', '#f2a65a'], [19.5, '#211c36', '#5a3a5c', '#c47a52'],
    [20.4, '#10122a', '#22203c', '#4a3550'], [21.3, '#07081a', '#0e1024', '#1b1d33'], [24, '#06070f', '#0b0d1c', '#151a2e'],
  ];
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
  const skyAt = (h) => {
    let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++;
    const [h0, ...a] = SKY[i], [h1, ...b] = SKY[i + 1], t = (h - h0) / (h1 - h0 || 1);
    return a.map((c, k) => mix(c, b[k], Math.min(1, Math.max(0, t))));
  };
  // Birds stay readable: dark on a light sky, pale on a dark one.
  const inkAt = (h) => (h >= 6.6 && h < 20 ? 'rgba(27,26,34,.85)' : 'rgba(230,224,240,.55)');

  const cv = document.getElementById('sky'), g = cv.getContext('2d', { alpha: false });
  // A fixed sky area in birds' units, shaped like the window (ultrawide and multi-monitor too).
  const AREA = 57600;
  const shape = () => { const a = innerWidth / Math.max(1, innerHeight), w = Math.sqrt(AREA * a); return { width: w, height: AREA / w }; };
  // Default: about 1,050 birds on a 1920x1080 screen, more on a bigger one, fewer on a phone.
  const birdsWanted = () => num('birds', 50, 3000) ?? Math.round(Math.min(2100, Math.max(750, 1050 * Math.sqrt((innerWidth * innerHeight) / (1920 * 1080)))));
  P.sep = 3.6; P.view = 12;

  let f = null, phase = null, pointer = null, lastMove = 0;
  // A new flock, rising out of the reeds (dawn), or already up (the page opened in daytime).
  function newFlock(fromReeds) {
    const s = shape(), fl = createFlock({ n: birdsWanted(), ...s, seed: seedNow() });
    if (fromReeds) for (const b of fl.birds) { b.x = s.width * (0.3 + Math.random() * 0.4); b.y = s.height - 1 - Math.random() * 2; b.vx = (Math.random() - 0.5) * 1.2; b.vy = -0.4 - Math.random() * 0.8; }
    return fl;
  }
  // A flock that has already gone to roost (the page opened at night).
  function sleepingFlock() {
    const fl = newFlock(false), s = shape();
    fl.landed = fl.birds.map(() => ({ x: s.width * (0.3 + Math.random() * 0.4), y: s.height - 1 - Math.random() * 2 }));
    fl.birds = []; fl.dusk = 0;
    return fl;
  }
  function enter(p) {
    phase = p;
    if (p === 'dawn') { f = newFlock(true); setLoose(true); }
    else if (p === 'day') { if (!f || !f.birds.length) f = newFlock(false); setLoose(false); delete f.dusk; }
    else if (p === 'dusk') { if (!f || !f.birds.length) f = newFlock(false); setLoose(false); } // they fly on through the sunset
    else if (p === 'night') { if (!f) f = sleepingFlock(); else if (f.birds.length && f.dusk == null) f.dusk = f.tick; } // stragglers still land
  }
  // At dawn the birds spread out before they gather: weak cohesion, no pull to the roost.
  const DEFAULTS = { wCoh: P.wCoh, wAli: P.wAli, wRoost: P.wRoost };
  function setLoose(loose) { Object.assign(P, loose ? { wCoh: 0.002, wAli: 0.03, wRoost: 0.0004 } : DEFAULTS); }

  function fit() {
    // One canvas pixel per CSS pixel at most: plenty for short strokes, and half the work on high-DPI screens.
    const k = Math.min(1, devicePixelRatio || 1);
    cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k);
    if (!f) return;
    const s = shape(), kx = s.width / f.width, ky = s.height / f.height;
    for (const b of [...f.birds, ...(f.landed || []), f.falcon]) { b.x *= kx; b.y *= ky; }
    f.width = s.width; f.height = s.height;
  }
  addEventListener('resize', fit);

  const move = (e) => { if (!f) return; pointer = { x: e.clientX / innerWidth * f.width, y: e.clientY / innerHeight * f.height }; lastMove = performance.now(); };
  addEventListener('pointermove', move, { passive: true });
  addEventListener('mousemove', move, { passive: true });

  function draw(h) {
    const W = cv.width, H = cv.height, sx = W / f.width, sy = H / f.height, [top, mid, low] = skyAt(h);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, top); grad.addColorStop(0.55, mid); grad.addColorStop(1, low);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    // The reedbed along the bottom, always there.
    g.strokeStyle = h >= 6.6 && h < 20 ? 'rgba(40,36,30,.55)' : 'rgba(10,10,18,.8)';
    g.lineWidth = Math.max(1, sx * 0.25);
    g.beginPath();
    for (let x = f.width * 0.26; x < f.width * 0.74; x += 0.9) { const k = Math.sin(x * 12.9898) * 43758.5453 % 1, hgt = 2 + Math.abs(k) * 3.5; g.moveTo(x * sx, H); g.lineTo((x + k * 0.6) * sx, H - hgt * sy); }
    g.stroke();
    g.strokeStyle = inkAt(h); g.lineWidth = Math.max(1.4, sx * 0.45); g.lineCap = 'round';
    g.beginPath();
    for (const b of f.birds) { const x = b.x * sx, y = b.y * sy; g.moveTo(x, y); g.lineTo(x - b.vx * sx * 1.2, y - b.vy * sy * 1.2); }
    for (const b of f.landed || []) { const x = b.x * sx, y = b.y * sy; g.moveTo(x, y); g.lineTo(x, y - sy * 1.2); }
    g.stroke();
  }

  // The frame loop: about 30 a second (6 at night, when nothing moves), and none while hidden.
  let raf = 0, last = 0, frames = 0;
  const cost = { step: 0, draw: 0 };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const h = hourNow(), p = phaseAt(h);
    const minGap = p === 'night' && !(f && f.birds.length) ? 160 : 32;
    if (now - last < minGap) return;
    last = now;
    if (p !== phase) enter(p);
    if (p === 'dusk' && h >= ROOST && f.dusk == null) f.dusk = f.tick; // and go down to the reeds as the light goes
    if (pointer && now - lastMove < 2500) { f.falcon.x = pointer.x; f.falcon.y = pointer.y; f.falcon.vx = f.falcon.vy = 0; f.manual = 1; }
    else pointer = null; // idle: the falcon hunts on its own
    const t0 = performance.now(); step(f); const t1 = performance.now(); draw(h); const t2 = performance.now();
    cost.step += t1 - t0; cost.draw += t2 - t1;
    frames++;
    window.wallpaperState = { phase, hour: h, birds: f.birds.length, landed: (f.landed || []).length, falcon: pointer ? 'pointer' : 'hunting', frames, msPerFrame: { step: +(cost.step / frames).toFixed(2), draw: +(cost.draw / frames).toFixed(2) } };
  }
  function start() { if (!raf) { last = 0; raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  enter(phaseAt(hourNow()));
  fit();
  if (!document.hidden) start();
})();
