// lanterns.js: draws the meadow and wires the lantern. No sound, nothing stored or sent.
'use strict';
(() => {
  const { meadow } = globalThis.Meadow;
  const cv = document.getElementById('field'), g = cv.getContext('2d', { alpha: false });
  const $ = (id) => document.getElementById(id);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // The field keeps the window's shape at a fixed area, so a phone and a wide screen hold the same crowd.
  const AREA = 16000;
  const shape = () => { const a = innerWidth / Math.max(1, innerHeight), w = Math.sqrt(AREA * a); return { width: w, height: AREA / w }; };
  let m, glows = [], held = null;
  const make = () => { m = meadow({ n: 240, ...shape(), nudge: +$('listen').value, refractory: +$('rest').value, seed: 1 + Math.floor(Math.random() * 1e6) }); glows = []; held = null; };
  make();

  function fit() {
    const k = Math.min(devicePixelRatio || 1, 2);
    cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k);
  }
  addEventListener('resize', () => { fit(); const s = shape(); if (Math.abs(s.width - m.width) > 1) make(); });
  fit();

  // Grass silhouettes along the bottom, made once per size.
  const blades = Array.from({ length: 240 }, (_, i) => ({ x: (i + Math.random()) / 240, h: 0.04 + Math.random() * 0.09, lean: (Math.random() - 0.5) * 0.03 }));

  // Your lantern: at a point (from a tap or click), or near the middle of the meadow (from the button or Space).
  let lastLantern = null;
  function lantern(px, py) {
    const x = px == null ? m.width * (0.5 + (Math.random() - 0.5) * 0.1) : px, y = py == null ? m.height * 0.6 : py;
    m.lantern(x, y);
    glows.push({ x, y, t: 0 }); held = { x, y };
    lastLantern = performance.now();
  }
  cv.addEventListener('pointerdown', (e) => { lantern(e.clientX / innerWidth * m.width, e.clientY / innerHeight * m.height); wake(); });
  $('flash').addEventListener('click', () => { lantern(); wake(); });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === ' ' && !/BUTTON|INPUT|SELECT|SUMMARY/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); lantern(); wake(); }
  });
  $('listen').addEventListener('input', () => { m.nudge = +$('listen').value; label(); wake(); });
  $('scatter').addEventListener('click', () => { make(); wake(); });
  $('rest').addEventListener('input', () => { m.refractory = +$('rest').value; restLabel(); wake(); });
  const restLabel = () => { $('rest-v').textContent = `(${Math.round(+$('rest').value * 100)}% of a cycle)`; };
  restLabel();
  const label = () => { $('listen-v').textContent = `(${Math.round(+$('listen').value / 0.12 * 100)}%)`; };
  label();

  function draw() {
    const W = cv.width, H = cv.height, sx = W / m.width, sy = H / m.height, k = Math.min(sx, sy), px = W / innerWidth;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#05070d'); sky.addColorStop(0.7, '#0a1213'); sky.addColorStop(1, '#0d1a14');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // Lantern glows, fading over a second.
    for (const l of glows) {
      const a = Math.max(0, 1 - l.t / 1.0), r = (6 + 14 * l.t) * k;
      const grd = g.createRadialGradient(l.x * sx, l.y * sy, 0, l.x * sx, l.y * sy, r);
      grd.addColorStop(0, `rgba(242,180,90,${0.55 * a})`); grd.addColorStop(1, 'rgba(242,180,90,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(l.x * sx, l.y * sy, r, 0, Math.PI * 2); g.fill();
    }
    // The lantern itself, where you last held it up: a small warm light that stays.
    if (held) {
      const x = held.x * sx, y = held.y * sy, r = 3.2 * k;
      const grd = g.createRadialGradient(x, y, 0, x, y, r);
      grd.addColorStop(0, 'rgba(255,214,150,.9)'); grd.addColorStop(0.3, 'rgba(242,180,90,.35)'); grd.addColorStop(1, 'rgba(242,180,90,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // Fireflies: a faint dot always, a soft green-gold glow just after a flash.
    g.globalCompositeOperation = 'lighter';
    for (const f of m.flies) {
      const x = f.x * sx, y = f.y * sy, glow = Math.exp(-f.lit / 0.12);
      if (glow > 0.03) {
        const r = Math.max(7 * px, (0.5 + 1.3 * glow) * k * 2); // at least 7 screen pixels, so phones see them too
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0, `rgba(240,248,150,${0.9 * glow})`); grd.addColorStop(0.25, `rgba(200,236,100,${0.35 * glow})`); grd.addColorStop(1, 'rgba(120,200,60,0)');
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = 'rgba(170,190,120,.3)'; g.beginPath(); g.arc(x, y, Math.max(1.3 * px, 0.22 * k), 0, Math.PI * 2); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.strokeStyle = '#020403'; g.lineWidth = Math.max(1, k * 0.35);
    g.beginPath();
    for (const b of blades) { const x = b.x * W; g.moveTo(x, H); g.lineTo(x + b.lean * W, H - b.h * H); }
    g.stroke();
  }

  // Readouts, a few times a second.
  let lastRead = 0;
  function read(now) {
    if (now - lastRead < 300) return;
    lastRead = now;
    const recent = lastLantern != null && now - lastLantern < 4000;
    $('withyou').innerHTML = `Flashing with you: <b>${recent ? Math.round(m.withYou() * m.flies.length) : '–'}</b> of ${m.flies.length}`;
    $('together').innerHTML = `In step with each other: <b>${Math.round(m.order() * 100)}%</b>`;
    window.lanternsState = { order: m.order(), withYou: m.withYou(), flies: m.flies.length, t: m.t };
  }

  // About 30 frames a second; paused while hidden; with reduced motion, it runs for a while after each touch.
  let raf = 0, last = 0, awakeUntil = 0;
  function wake() { awakeUntil = performance.now() + 15000; if (!raf && !document.hidden) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0;
    if (still && now > awakeUntil) { draw(); return; }
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - (last || now)) / 1000);
    if (now - last < 30) return;
    last = now;
    m.step(dt || 1 / 30);
    for (const l of glows) l.t += dt;
    glows = glows.filter((l) => l.t < 1.2);
    draw(); read(now);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else { last = 0; wake(); } });
  // Let the meadow settle for a few seconds before it is shown, so it opens alive.
  for (let i = 0; i < 90; i++) m.step(1 / 30);
  draw(); read(performance.now()); wake();
})();
