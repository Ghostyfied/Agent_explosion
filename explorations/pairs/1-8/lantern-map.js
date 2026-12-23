// Two maps of the meadow (from lantern-data.js): each firefly coloured by how
// uncertain its flashes are (0 bits: always nudged, or always its own clock;
// 1 bit: half and half). Left, the meadow left alone; right, with a lantern at the centre.
(function () {
  'use strict';
  const L = window.LANTERN, NS = 'http://www.w3.org/2000/svg';
  if (!L) return;
  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const colour = (h) => `hsl(${Math.round(210 - 170 * h)}, ${60 + 30 * h}%, ${38 + 22 * h}%)`; // calm blue -> hot orange
  for (const [id, flies, lantern] of [['mapSync', L.sync, false], ['mapLantern', L.lantern, true]]) {
    const svg = document.getElementById(id);
    if (!svg) continue;
    if (lantern) svg.appendChild(el('circle', { cx: L.lanternAt[0], cy: L.lanternAt[1], r: L.reach, fill: 'none', stroke: 'currentColor', 'stroke-dasharray': '2 2', 'stroke-width': 0.5, opacity: 0.6 }));
    for (const [x, y, h] of flies) svg.appendChild(el('circle', { cx: x, cy: y, r: 1.6, fill: colour(h) }));
    const mean = (a) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
    const inside = flies.filter(([x, y]) => Math.hypot(x - 80, y - 50) < 15).map((f) => f[2]);
    const far = flies.filter(([x, y]) => Math.hypot(x - 80, y - 50) >= 30).map((f) => f[2]);
    const cap = document.getElementById(id + 'Cap');
    if (cap) cap.textContent = `${lantern ? 'With a lantern every 1.6 s' : 'Left alone'}: ${mean(inside).toFixed(2)} bits within 15 units of the centre, ${mean(far).toFixed(2)} beyond 30.`;
  }
})();
