// meadow.js: a field of pulse-coupled fireflies, and you with a lantern.
// Each firefly's phase climbs from 0 to 1 at its own pace; at 1 it flashes and
// starts again. A flash nudges the phase of every firefly within reach a little
// forward, and a nudge that carries one over the top makes it flash at once, so
// flashes spread as waves and, over time, the field falls into step (the
// mechanism Mirollo and Strogatz analysed in 1990). Just after flashing a
// firefly ignores nudges for a moment (refractory). Your lantern is one more
// flash, brighter and farther-reaching, wherever you put it.
// Shared by the page (globalThis.Meadow) and the tests (module.exports).
'use strict';

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

function meadow({ n = 220, width = 160, height = 100, period = 1.6, spread = 0.08, reach = 14, nudge = 0.06, refractory = 0.15, seed = 1 } = {}) {
  const rand = rng(seed);
  const flies = Array.from({ length: n }, () => ({
    x: rand() * width, y: height * 0.15 + rand() * height * 0.65, // above the grass and the controls
    phase: rand(),
    rate: 1 / (period * (1 + (rand() - 0.5) * 2 * spread)), // phases per second
    lit: 0, // seconds since the last flash
  }));
  const m = { flies, width, height, reach, nudge, refractory, t: 0, flashes: [], you: [] };
  // Neighbour lists, computed once: fireflies stay where they are.
  const near = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r;
  m.neighbours = flies.map((a, i) => flies.map((b, j) => j).filter((j) => j !== i && near(a, flies[j], reach)));

  // Flash firefly i now, and let the nudge cascade through its neighbours.
  function cascade(start) {
    const queue = [...start];
    while (queue.length) {
      const i = queue.pop();
      for (const j of m.neighbours[i]) {
        const g = flies[j];
        if (g.lit < 1e-9 || g.phase < m.refractory) continue; // just flashed, or resting
        g.phase += m.nudge;
        if (g.phase >= 1) { g.phase = 0; g.lit = 0; m.flashes.push(m.t); queue.push(j); }
      }
    }
  }

  // Advance time by dt seconds.
  m.step = (dt) => {
    m.t += dt;
    const fired = [];
    flies.forEach((f, i) => {
      f.lit += dt;
      f.phase += f.rate * dt;
      if (f.phase >= 1) { f.phase -= 1; f.lit = 0; fired.push(i); m.flashes.push(m.t); }
    });
    cascade(fired);
    if (m.flashes.length > 4000) m.flashes.splice(0, m.flashes.length - 4000);
  };

  // Your lantern at (x, y): every firefly within `r` that is not resting is nudged
  // by `strength`; the ones carried over the top flash with you, and pass it on.
  m.lantern = (x, y, { r = reach * 1.6, strength = 0.25 } = {}) => {
    const fired = [];
    flies.forEach((f, i) => {
      if (f.phase < m.refractory || (f.x - x) ** 2 + (f.y - y) ** 2 > r * r) return;
      f.phase += strength;
      if (f.phase >= 1) { f.phase = 0; f.lit = 0; fired.push(i); m.flashes.push(m.t); }
    });
    m.you.push(m.t);
    cascade(fired);
    return fired.length;
  };

  // How in step the whole field is: the Kuramoto order parameter of the phases
  // (0 = scattered, 1 = all together).
  m.order = () => {
    let cx = 0, cy = 0;
    for (const f of flies) { cx += Math.cos(2 * Math.PI * f.phase); cy += Math.sin(2 * Math.PI * f.phase); }
    return Math.hypot(cx, cy) / flies.length;
  };
  // Of the flashes in the last `window` seconds before and after your last
  // lantern flash, how many came within 0.12 s of it: the share keeping time with you.
  m.withYou = (fliesN = flies.length) => {
    const y = m.you[m.you.length - 1];
    if (y == null) return 0;
    const together = m.flashes.filter((t) => Math.abs(t - y) <= 0.12).length;
    return Math.min(1, together / fliesN);
  };
  return m;
}

const Meadow = { rng, meadow };
if (typeof module !== 'undefined') module.exports = Meadow; else globalThis.Meadow = Meadow;
