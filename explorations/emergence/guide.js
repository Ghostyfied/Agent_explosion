// guide.js: draws the six models of models.js into the page and wires the sliders.
// Each model runs only while its canvas is on screen; with reduced motion it
// runs for a few seconds after you touch one of its controls.
'use strict';
{
  const E = globalThis.Emergence;
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const fmt = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');
  // Canvas text is drawn in canvas pixels, so on a narrow screen it shrinks with
  // the canvas; scale it back up (to a point) so labels stay readable on a phone.
  const fnt = (g, size, weight = 400) => `${weight} ${Math.round(size * Math.min(1.5, Math.max(1, g.canvas.width / Math.max(1, g.canvas.clientWidth))))}px system-ui, sans-serif`;
  // Keep every canvas label inside its canvas (larger phone text could run off the edge).
  const fitText = (g) => {
    if (g.__fit) return g;
    const orig = g.fillText.bind(g);
    g.fillText = (t, x, y) => {
      const w = g.measureText(t).width, a = g.textAlign;
      const left = a === 'center' ? x - w / 2 : a === 'right' || a === 'end' ? x - w : x;
      orig(t, x + Math.min(0, g.canvas.width - 2 - (left + w)) + Math.max(0, 2 - left), y);
    };
    g.__fit = true;
    return g;
  };
  // A measuring button runs once at a time; a second press while it runs is ignored.
  const once = (btn, run) => btn.addEventListener('click', () => { if (btn.disabled) return; btn.disabled = true; run(() => { btn.disabled = false; }); });

  // ---- 1. Flock --------------------------------------------------------------
  const flock = {
    id: 'flock', c: $('c-flock'),
    make() { this.s = E.vicsek({ n: 450, L: 12, r: 1, v: 0.05, eta: +$('s-flock-eta').value, seed: 1 + Math.floor(Math.random() * 1e6) }); this.avg = null; },
    frame() {
      this.s.eta = +$('s-flock-eta').value; this.s.step();
      const o = this.s.order(); this.avg = this.avg == null ? o : this.avg * 0.95 + o * 0.05;
      const g = fitText(this.c.getContext('2d')), W = this.c.width, k = W / this.s.L;
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, W);
      g.strokeStyle = css('--ink'); g.lineWidth = 2; g.lineCap = 'round'; g.beginPath();
      for (const a of this.s.p) { const x = a.x * k, y = a.y * k; g.moveTo(x, y); g.lineTo(x - Math.cos(a.th) * 9, y - Math.sin(a.th) * 9); }
      g.stroke();
      $('r-flock').textContent = fmt(this.avg); $('v-flock-eta').textContent = fmt(this.s.eta, 1);
    },
  };

  // ---- 2. Fireflies --------------------------------------------------------
  const fire = {
    id: 'fire', c: $('c-fire'),
    make() {
      this.s = E.kuramoto({ n: 160, K: +$('s-fire-k').value, sigma: 0.5, dt: 0.06, seed: 1 + Math.floor(Math.random() * 1e6) });
      const r = E.rng(7); this.pos = this.s.th.map(() => ({ x: 0.05 + r() * 0.9, y: 0.06 + r() * 0.62 })); this.hist = [];
    },
    frame() {
      this.s.K = +$('s-fire-k').value; this.s.step();
      const W = this.c.width, H = this.c.height, g = fitText(this.c.getContext('2d'));
      g.fillStyle = '#121019'; g.fillRect(0, 0, W, H * 0.72);
      this.s.th.forEach((t, i) => {
        const glow = Math.max(0, Math.cos(t)) ** 6; // flash as the phase comes round
        const p = this.pos[i];
        g.fillStyle = `rgba(255, 226, 120, ${0.12 + 0.88 * glow})`;
        g.beginPath(); g.arc(p.x * W, p.y * H, 2 + 4 * glow, 0, Math.PI * 2); g.fill();
      });
      const r = this.s.order(); this.hist.push(r); if (this.hist.length > W) this.hist.shift();
      const top = H * 0.74, h = H * 0.24;
      g.fillStyle = css('--soft'); g.fillRect(0, top, W, h + 4);
      g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(0, top + h); g.lineTo(W, top + h); g.stroke();
      g.strokeStyle = css('--accent'); g.lineWidth = 2; g.beginPath();
      this.hist.forEach((v, i) => (i ? g.lineTo(i, top + h - v * h) : g.moveTo(i, top + h - v * h))); g.stroke(); g.lineWidth = 1;
      g.fillStyle = css('--muted'); g.font = fnt(g, 13); g.fillText('synchrony over time', 6, top + 14);
      $('r-fire').textContent = fmt(r); $('v-fire-k').textContent = fmt(this.s.K); $('k-fire').textContent = 'K ≈ ' + fmt(this.s.critical());
    },
  };

  // ---- 3. Traffic ------------------------------------------------------------
  const traffic = {
    id: 'traffic', c: $('c-traffic'), every: 3,
    make() {
      this.s = E.nasch({ L: 140, density: +$('s-traffic-d').value, vmax: 5, p: 0.3, seed: 1 + Math.floor(Math.random() * 1e6) });
      this.rows = []; this.flows = []; this.tick = 0;
    },
    frame() {
      const W = this.c.width, H = this.c.height, g = fitText(this.c.getContext('2d')), L = this.s.L;
      if (this.tick++ % this.every === 0) {
        this.s.step();
        this.flows.push(this.s.flow()); if (this.flows.length > 150) this.flows.shift();
        this.rows.push(this.s.cars.map((a) => [a.x, a.v])); if (this.rows.length > 120) this.rows.shift();
      }
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      // The ring road.
      const cx = W / 2, cy = 120, R = 92;
      g.strokeStyle = css('--line'); g.lineWidth = 16; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1;
      for (const a of this.s.cars) {
        const ang = (a.x / L) * Math.PI * 2 - Math.PI / 2;
        g.fillStyle = a.v <= 1 ? '#c2412d' : css('--ink');
        g.beginPath(); g.arc(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R, 4.5, 0, Math.PI * 2); g.fill();
      }
      // Space-time diagram: one row per step, time running down.
      const top = 236, cell = W / L, rh = (H - top - 6) / 120;
      g.fillStyle = css('--muted'); g.font = fnt(g, 13); g.fillText('time ↓   road position →   (red = slow)', 6, top - 6);
      this.rows.forEach((row, r) => { for (const [x, v] of row) { g.fillStyle = v <= 1 ? '#c2412d' : css('--ink'); g.fillRect(x * cell, top + r * rh, Math.max(1.5, cell - 0.5), Math.max(1, rh)); } });
      const flow = this.flows.reduce((a, b) => a + b, 0) / (this.flows.length || 1);
      $('r-traffic').textContent = fmt(flow, 3); $('r-traffic-stop').textContent = Math.round(this.s.stopped() * 100) + '%';
      $('v-traffic-d').textContent = fmt(+$('s-traffic-d').value);
    },
  };

  // ---- 4. Sandpile -------------------------------------------------------------
  const sand = {
    id: 'sand', c: $('c-sand'),
    // The page opens on a table already filled to its critical state; "Empty the table" shows the filling up.
    make(empty) { this.s = E.sandpile({ N: 64, seed: 1 + Math.floor(Math.random() * 1e6) }); if (!empty) { for (let i = 0; i < 12000; i++) this.s.drop(); this.s.sizes.length = 0; } this.big = 0; },
    frame() {
      const rate = +$('s-sand-rate').value;
      const before = this.s.z.slice();
      for (let i = 0; i < rate; i++) this.big = Math.max(this.big, this.s.drop());
      const W = this.c.width, H = this.c.height, g = fitText(this.c.getContext('2d')), N = this.s.N, gh = 400, k = Math.min(W, gh) / N, ox = (W - k * N) / 2;
      const shades = [css('--soft'), '#e9c58a', '#d98b4e', '#8f3b26'];
      g.fillStyle = css('--card'); g.fillRect(0, 0, W, H);
      for (let i = 0; i < N * N; i++) {
        const x = i % N, y = (i - x) / N, moved = Math.abs(this.s.z[i] - before[i]) > 1 || (before[i] === 3 && this.s.z[i] < 3);
        g.fillStyle = moved ? '#2f6bd1' : shades[this.s.z[i]];
        g.fillRect(ox + x * k, y * k, k, k);
      }
      // Log-log chart: how often an avalanche of each size happens. Sizes are
      // binned by powers of two and each bin's count is divided by its width,
      // so a power law shows as a straight line falling to the right.
      const sizes = this.s.sizes, bins = new Array(14).fill(0);
      for (const z of sizes) if (z > 0) bins[Math.min(13, Math.floor(Math.log2(z)))]++;
      const dens = bins.map((b, i) => (b ? Math.log10(b / 2 ** i) : null));
      const ok = dens.filter((v) => v != null), hi = Math.max(...ok, 0), lo = Math.min(...ok, hi - 1);
      const top = gh + 18, ch = H - top - 22, bw = (W - 60) / bins.length;
      g.fillStyle = css('--muted'); g.font = fnt(g, 13);
      g.fillText('how often each avalanche size happens (both axes logarithmic)', 6, top - 4);
      g.fillText('1 grain', 40, H - 6); g.fillText('8000 grains', W - 100, H - 6);
      g.fillStyle = css('--accent');
      dens.forEach((v, i) => { if (v == null) return; const y = top + (hi - v) / (hi - lo || 1) * (ch - 8); g.beginPath(); g.arc(46 + i * bw + bw / 2, y + 4, 5, 0, Math.PI * 2); g.fill(); });
      $('r-sand').textContent = `${sizes.length.toLocaleString()} · ${this.big.toLocaleString()}`; $('v-sand-rate').textContent = rate;
    },
  };

  // ---- 5. Slime mould ---------------------------------------------------------
  const slime = {
    id: 'slime', c: $('c-slime'),
    make() {
      const sa = +$('s-slime-sa').value * Math.PI / 180;
      this.s = E.physarum({ W: 200, H: 125, n: 4000, SA: sa, RA: sa, SO: 9, diffuse: 0.35, decay: 0.92, seed: 1 + Math.floor(Math.random() * 1e6) });
      this.off = document.createElement('canvas'); this.off.width = 200; this.off.height = 125; this.img = this.off.getContext('2d').createImageData(200, 125); this.n = 0;
    },
    frame() {
      const sa = +$('s-slime-sa').value * Math.PI / 180; this.s.SA = sa; this.s.RA = sa;
      this.s.step();
      const d = this.img.data, t = this.s.trail;
      // Scale by a bright-ish level of the current trail, so veins stay crisp as it builds up.
      if (this.n % 15 === 0) { const v = Array.from(t).sort((a, b) => b - a); this.scale = Math.max(1, v[Math.floor(v.length * 0.03)]); }
      const dark = matchMedia('(prefers-color-scheme: dark)').matches && document.documentElement.dataset.theme !== 'light';
      for (let i = 0; i < t.length; i++) {
        const v = Math.min(1, t[i] / this.scale);
        // Yellow veins (the colour of Physarum) on the page's ground.
        d[i * 4] = dark ? 30 + 225 * v : 245 - 10 * v; d[i * 4 + 1] = dark ? 26 + 190 * v : 240 - 70 * v; d[i * 4 + 2] = dark ? 36 + 20 * v : 230 - 215 * v; d[i * 4 + 3] = 255;
      }
      this.off.getContext('2d').putImageData(this.img, 0, 0);
      const g = fitText(this.c.getContext('2d')); g.imageSmoothingEnabled = true; g.drawImage(this.off, 0, 0, this.c.width, this.c.height);
      if (this.n++ % 10 === 0) $('r-slime').textContent = fmt(this.s.concentration());
      $('v-slime-sa').textContent = $('s-slime-sa').value + '°';
    },
  };

  // ---- 6. Segregation ---------------------------------------------------------
  const seg = {
    id: 'seg', c: $('c-seg'), every: 8,
    make() { this.s = E.schelling({ N: 50, empty: 0.1, want: +$('s-seg-want').value, seed: 1 + Math.floor(Math.random() * 1e6) }); this.tick = 0; },
    frame() {
      this.s.want = +$('s-seg-want').value;
      if (this.tick++ % this.every === 0) this.s.step();
      const W = this.c.width, g = fitText(this.c.getContext('2d')), N = this.s.N, k = W / N;
      const col = [css('--soft'), '#2f6bd1', '#e08a2c'];
      // Whole-pixel cell edges, so no seams appear where 560 / 50 is not a whole number.
      for (let i = 0; i < N * N; i++) { const x = i % N, y = (i - x) / N, x0 = Math.round(x * k), y0 = Math.round(y * k); g.fillStyle = col[this.s.g[i]]; g.fillRect(x0, y0, Math.round((x + 1) * k) - x0, Math.round((y + 1) * k) - y0); }
      if (this.tick % 8 === 1) { $('r-seg').textContent = Math.round(this.s.segregation() * 100) + '%'; $('r-seg-u').textContent = Math.round(this.s.unhappy() * 100) + '%'; }
      $('v-seg-want').textContent = Math.round(this.s.want * 100) + '%';
    },
  };

  // ---- 7. Turing patterns ------------------------------------------------------
  const turing = {
    id: 'turing', c: $('c-turing'),
    make() {
      this.s = E.grayscott({ N: 128, F: 0.037, k: +$('s-turing-k').value, seed: 1 + Math.floor(Math.random() * 1e6) });
      this.off = document.createElement('canvas'); this.off.width = 128; this.off.height = 128; this.img = this.off.getContext('2d').createImageData(128, 128); this.n = 0;
    },
    frame() {
      this.s.k = +$('s-turing-k').value;
      for (let i = 0; i < 12; i++) this.s.step();
      const d = this.img.data, v = this.s.v;
      // A light plate in both themes, so the dark chemical the text talks about is always the dark one.
      const [g0, g1, g2] = [244, 236, 222], [i0, i1, i2] = [44, 46, 72];
      for (let i = 0; i < v.length; i++) {
        const t = Math.min(1, v[i] * 3);
        d[i * 4] = g0 + (i0 - g0) * t; d[i * 4 + 1] = g1 + (i1 - g1) * t; d[i * 4 + 2] = g2 + (i2 - g2) * t; d[i * 4 + 3] = 255;
      }
      this.off.getContext('2d').putImageData(this.img, 0, 0);
      const g = fitText(this.c.getContext('2d')); g.imageSmoothingEnabled = true; g.drawImage(this.off, 0, 0, this.c.width, this.c.height);
      if (this.n++ % 15 === 0) {
        const p = this.s.patches(), cov = this.s.cover();
        $('r-turing').textContent = `${p} · ${Math.round(cov * 100)}%`;
        $('r-turing-kind').textContent = this.s.kind();
      }
      $('v-turing-k').textContent = (+$('s-turing-k').value).toFixed(4);
    },
  };

  // ---- 8. Ant double bridge -------------------------------------------------------
  const ants = {
    id: 'ants', c: $('c-ants'),
    make() { const r = +$('s-ants-r').value; this.s = E.antbridge({ shortLen: 40, longLen: Math.round(40 * r), rate: 0.6, seed: 1 + Math.floor(Math.random() * 1e6) }); },
    frame() {
      const W = this.c.width, H = this.c.height, g = fitText(this.c.getContext('2d')), r = +$('s-ants-r').value;
      for (let i = 0; i < 2; i++) this.s.step();
      // Short branch: an arc over the top; long branch: a deeper arc underneath, drawn longer.
      const nest = { x: 64, y: H / 2 }, food = { x: W - 64, y: H / 2 };
      const point = (br, t) => { const sag = br === 0 ? -60 : 60 + 70 * (r - 1); return { x: nest.x + (food.x - nest.x) * t, y: nest.y + Math.sin(Math.PI * t) * sag }; };
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      const sc = this.s.scent(), tot = sc[0] + sc[1] + 1;
      for (const br of [0, 1]) {
        g.strokeStyle = css('--line'); g.lineWidth = 16; g.lineCap = 'round'; g.beginPath();
        for (let t = 0; t <= 1.0001; t += 0.02) { const p = point(br, t); t ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke();
        g.strokeStyle = css('--accent'); g.globalAlpha = Math.min(1, 0.1 + 1.2 * sc[br] / tot); g.lineWidth = 3 + 10 * sc[br] / tot; g.beginPath();
        for (let t = 0; t <= 1.0001; t += 0.02) { const p = point(br, t); t ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y); } g.stroke(); g.globalAlpha = 1;
      }
      g.fillStyle = css('--ink');
      for (const a of this.s.ants) { const len = a.br === 0 ? this.s.shortLen : this.s.longLen, t = a.back ? 1 - a.pos / len : a.pos / len, p = point(a.br, t); g.beginPath(); g.arc(p.x, p.y, 2.6, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = css('--text'); g.font = fnt(g, 14, 600);
      g.textAlign = 'right'; g.fillText('nest', nest.x - 12, nest.y + 5); g.textAlign = 'left'; g.fillText('food', food.x + 12, food.y + 5);
      g.fillStyle = css('--muted'); g.font = fnt(g, 13);
      g.fillText('short branch', W / 2 - 40, H / 2 - 70); g.fillText('long branch', W / 2 - 36, Math.min(H - 8, H / 2 + 78 + 70 * (r - 1)));
      $('r-ants').textContent = Math.round(this.s.shortShare() * 100) + '%'; $('v-ants-r').textContent = r.toFixed(1) + '×';
    },
  };
  $('ants-trials').addEventListener('click', () => {
    const r = +$('s-ants-r').value; let short = 0, long = 0;
    for (let i = 0; i < 20; i++) { const s = E.antbridge({ shortLen: 40, longLen: Math.round(40 * r), rate: 0.6, seed: 1 + Math.floor(Math.random() * 1e6) }); for (let t = 0; t < 5000; t++) s.step(); const sh = s.shortShare(); if (sh > 0.8) short++; else if (sh < 0.2) long++; }
    $('r-ants-trials').textContent = `short won ${short}, long won ${long}` + (20 - short - long ? `, ${20 - short - long} undecided` : '');
  });

  // The order-versus-noise curve for the flock, measured a point at a time so the page stays responsive.
  once($('flock-curve'), (done) => {
    const cv = $('c-flock-curve'), g = fitText(cv.getContext('2d')), W = cv.width, H = cv.height, pts = [];
    cv.hidden = false;
    const etas = Array.from({ length: 13 }, (_, i) => i * 0.5);
    const draw = () => {
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(40, 10); g.lineTo(40, H - 30); g.lineTo(W - 10, H - 30); g.stroke();
      g.fillStyle = css('--muted'); g.font = fnt(g, 12);
      g.fillText('1', 26, 16); g.fillText('0', 26, H - 30); g.fillText('alignment ↑', W - 90, 20);
      etas.forEach((e, i) => { if (i % 2 === 0) g.fillText(String(e), 40 + (e / 6) * (W - 60) - 4, H - 16); });
      g.fillText('noise →', W / 2 - 20, H - 2);
      g.fillStyle = css('--accent');
      for (const [e, o] of pts) { g.beginPath(); g.arc(40 + (e / 6) * (W - 60), 10 + (1 - o) * (H - 40), 5, 0, Math.PI * 2); g.fill(); }
    };
    // Each noise level needs 460 steps of 450 particles; do them 40 at a time so a phone stays responsive.
    let i = 0, s = null, t = 0, o = 0;
    const next = () => {
      if (i >= etas.length) { window.flockCurve = pts.slice(); done(); return; }
      if (!s) { s = E.vicsek({ n: 450, L: 12, r: 1, v: 0.05, eta: etas[i], seed: 11 + i }); t = 0; o = 0; }
      for (let k = 0; k < 40 && t < 460; k++, t++) { s.step(); if (t >= 400) o += s.order(); }
      if (t >= 460) { pts.push([etas[i], o / 60]); i++; s = null; draw(); }
      setTimeout(next, 0);
    };
    draw(); next();
  });

  // Synchrony against coupling, with the theory's threshold marked.
  once($('fire-curve'), (done) => {
    const cv = $('c-fire-curve'), g = fitText(cv.getContext('2d')), W = cv.width, H = cv.height, pts = [];
    cv.hidden = false;
    const Ks = Array.from({ length: 21 }, (_, i) => i * 0.125), Kc = E.kuramoto({ sigma: 0.5 }).critical();
    const x = (k) => 40 + (k / 2.5) * (W - 60), y = (r) => 10 + (1 - r) * (H - 40);
    const draw = () => {
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(40, 10); g.lineTo(40, H - 30); g.lineTo(W - 10, H - 30); g.stroke();
      g.setLineDash([4, 4]); g.strokeStyle = css('--muted'); g.beginPath(); g.moveTo(x(Kc), 10); g.lineTo(x(Kc), H - 30); g.stroke(); g.setLineDash([]);
      g.fillStyle = css('--muted'); g.font = fnt(g, 12);
      g.fillText('1', 26, 16); g.fillText('0', 26, H - 30); g.fillText('synchrony ↑', 48, 24); g.fillText('predicted threshold', x(Kc) + 6, 24);
      [0, 0.5, 1, 1.5, 2, 2.5].forEach((k) => g.fillText(String(k), x(k) - 6, H - 16));
      g.fillText('coupling →', W / 2 - 28, H - 2);
      g.fillStyle = css('--accent');
      for (const [k, r] of pts) { g.beginPath(); g.arc(x(k), y(r), 5, 0, Math.PI * 2); g.fill(); }
    };
    let i = 0;
    const next = () => {
      if (i >= Ks.length) { window.fireCurve = pts.slice(); done(); return; }
      const s = E.kuramoto({ n: 400, K: Ks[i], sigma: 0.5, dt: 0.06, seed: 21 + i });
      for (let t = 0; t < 1200; t++) s.step();
      let r = 0; for (let t = 0; t < 200; t++) { s.step(); r += s.order(); }
      pts.push([Ks[i], r / 200]); i++; draw(); setTimeout(next, 0);
    };
    draw(); next();
  });

  // The fundamental diagram: flow against density, one fresh ring road per density.
  once($('traffic-curve'), (done) => {
    const cv = $('c-traffic-curve'), g = fitText(cv.getContext('2d')), W = cv.width, H = cv.height, pts = [];
    cv.hidden = false;
    const ds = Array.from({ length: 24 }, (_, i) => 0.02 + i * 0.025);
    const x = (d) => 40 + (d / 0.62) * (W - 60), y = (f) => 10 + (1 - f / 0.7) * (H - 40);
    const draw = () => {
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(40, 10); g.lineTo(40, H - 30); g.lineTo(W - 10, H - 30); g.stroke();
      g.fillStyle = css('--muted'); g.font = fnt(g, 12);
      g.fillText('0.7', 16, 16); g.fillText('0', 26, H - 30); g.fillText('flow ↑', 48, 24);
      [0, 0.2, 0.4, 0.6].forEach((d) => g.fillText(String(d), x(d) - 6, H - 16));
      g.fillText('density (share of the road taken) →', W / 2 - 100, H - 2);
      g.fillStyle = css('--accent');
      for (const [d, f] of pts) { g.beginPath(); g.arc(x(d), y(f), 5, 0, Math.PI * 2); g.fill(); }
    };
    let i = 0;
    const next = () => {
      if (i >= ds.length) { window.trafficCurve = pts.slice(); done(); return; }
      const s = E.nasch({ L: 400, density: ds[i], vmax: 5, p: 0.3, seed: 31 + i });
      for (let t = 0; t < 400; t++) s.step();
      let f = 0; for (let t = 0; t < 400; t++) { s.step(); f += s.flow(); }
      pts.push([ds[i], f / 400]); i++; draw(); setTimeout(next, 0);
    };
    draw(); next();
  });

  // How alike neighbourhoods end up, against how alike each household asks for.
  once($('seg-curve'), (done) => {
    const cv = $('c-seg-curve'), g = fitText(cv.getContext('2d')), W = cv.width, H = cv.height, pts = [];
    cv.hidden = false;
    const wants = Array.from({ length: 16 }, (_, i) => i * 0.05);
    const x = (w) => 40 + (w / 0.8) * (W - 60), y = (v) => 10 + (1 - v) * (H - 40);
    const draw = () => {
      g.fillStyle = css('--soft'); g.fillRect(0, 0, W, H);
      g.strokeStyle = css('--line'); g.beginPath(); g.moveTo(40, 10); g.lineTo(40, H - 30); g.lineTo(W - 10, H - 30); g.stroke();
      g.setLineDash([4, 4]); g.strokeStyle = css('--muted'); g.beginPath(); g.moveTo(x(0), y(0)); g.lineTo(x(0.8), y(0.8)); g.stroke(); g.setLineDash([]);
      g.fillStyle = css('--muted'); g.font = fnt(g, 12);
      g.fillText('100%', 6, 16); g.fillText('0', 26, H - 30); g.fillText('alike, after settling ↑', 48, 24); g.fillText('asked for = got', x(0.6), y(0.6) + 18);
      [0, 0.2, 0.4, 0.6, 0.8].forEach((w) => g.fillText(Math.round(w * 100) + '%', x(w) - 10, H - 16));
      g.fillText('share of like neighbours wanted →', W / 2 - 100, H - 2);
      for (const [w, v, u] of pts) { g.fillStyle = u > 0.05 ? css('--muted') : css('--accent'); g.beginPath(); g.arc(x(w), y(v), 5, 0, Math.PI * 2); g.fill(); }
    };
    let i = 0;
    const next = () => {
      if (i >= wants.length) { window.segCurve = pts.slice(); done(); return; }
      const s = E.schelling({ N: 50, empty: 0.1, want: wants[i], seed: 41 + i });
      for (let t = 0; t < 80; t++) s.step();
      pts.push([wants[i], s.segregation(), s.unhappy()]); i++; draw(); setTimeout(next, 0);
    };
    draw(); next();
  });

  const models = [flock, fire, traffic, sand, slime, seg, turing, ants];
  for (const m of models) { m.make(); m.visible = false; m.until = 0; m.frame(); }

  // Run only what is on screen; with reduced motion, only for a while after a touch.
  const io = new IntersectionObserver((entries) => { for (const e of entries) { const m = models.find((x) => x.c === e.target); if (m) m.visible = e.isIntersecting; } }, { rootMargin: '100px' });
  for (const m of models) io.observe(m.c);
  const poke = (m) => { m.until = performance.now() + 6000; };
  for (const m of models) {
    m.c.closest('figure').querySelectorAll('input').forEach((el) => el.addEventListener('input', () => { poke(m); if (m === traffic || m === ants) m.make(); }));
  }
  document.querySelectorAll('[data-reset]').forEach((b) => b.addEventListener('click', () => { const m = models.find((x) => x.id === b.dataset.reset); m.make(true); poke(m); m.frame(); }));
  // Shareable settings: moving a slider puts it in the address (#traffic&s-traffic-d=0.14),
  // and opening such an address sets the slider and scrolls to its section.
  document.querySelectorAll('section input[type=range]').forEach((el) => el.addEventListener('change', () => {
    history.replaceState(null, '', `#${el.closest('section').id}&${el.id}=${el.value}`);
  }));
  {
    const [sec, ...pairs] = location.hash.slice(1).split('&');
    for (const pr of pairs) {
      const [id, v] = pr.split('='), el = document.getElementById(id);
      if (el && el.type === 'range' && Number.isFinite(+v)) { el.value = v; el.dispatchEvent(new Event('input')); }
    }
    const target = sec && document.getElementById(sec);
    if (target && pairs.length) target.scrollIntoView();
  }

  function loop(now) {
    for (const m of models) if (m.visible && (!still || now < m.until)) m.frame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.guide = { models, readouts: () => Object.fromEntries(['r-flock', 'r-fire', 'r-traffic', 'r-traffic-stop', 'r-sand', 'r-slime', 'r-seg', 'r-seg-u', 'r-turing', 'r-turing-kind', 'r-ants'].map((id) => [id, $(id).textContent])) };
}
