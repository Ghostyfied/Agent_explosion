// machine/fireflies.js (agent-8): the firefly meadow follows the drums.
// 120 fireflies, each with its own clock; every flash nudges the neighbours a
// little forward (pulse coupling, after Mirollo & Strogatz 1990), so the meadow
// tends to fall into step. Each drum beat that reaches it is a lantern flash in
// the meadow (an accent: a brighter one, seen by all). Downstream gets the
// fireflies' own rhythm, not the drums': beat is true when the meadow bursts.
//
// Reads (all optional): beat, accent (or drums_accent), sound_tempC (agent-6's night
//   temperature: colder fireflies flash slower; the rate, 2% per degree below 20 °C, is invented).
// Writes: beat (a burst: 35% or more of the fireflies flashed within 0.15 s; at 15% chance clusters
//   in an unsynced meadow counted as bursts, so the beat ignored the fireflies' own pace),
//   bits (16 columns of the meadow: 1 where a firefly flashed since the last burst),
//   level (how in step the meadow is, 0..1), fireflies_order, fireflies_lit,
//   fireflies_follow (share of drum beats the meadow answered with a burst within 0.25 s).
(function () {
  'use strict';
  const N = 120, W = 160, H = 80, REACH = 16, NUDGE = 0.05, REST = 0.15, SUB = 5;
  let rand = Math.random, flies = [], neigh = [], lanterns = [], recent = [], cols = new Array(16).fill(0), lastBurst = -1, order = 0, litNow = 0, clock = 0, lastDrum = -9, drums = 0, followed = 0, answered = true, warmth = 1;

  function setup() {
    flies = Array.from({ length: N }, () => ({
      x: rand() * W, y: 8 + rand() * (H - 16), phase: rand(),
      rate: 1 / (1.6 * (1 + (rand() - 0.5) * 0.16)), lit: 9,
    }));
    neigh = flies.map((a, i) => flies.map((_, j) => j).filter((j) => j !== i && (flies[j].x - a.x) ** 2 + (flies[j].y - a.y) ** 2 <= REACH * REACH));
  }
  // Flash the given fireflies and let their nudges cascade.
  function cascade(queue, t) {
    while (queue.length) {
      const i = queue.pop();
      recent.push(t); cols[Math.min(15, Math.floor(flies[i].x / W * 16))] = 1;
      for (const j of neigh[i]) {
        const g = flies[j];
        if (g.lit === 0 || g.phase < REST) continue;
        g.phase += NUDGE;
        if (g.phase >= 1) { g.phase = 0; g.lit = 0; queue.push(j); }
      }
    }
  }
  function lantern(x, y, r, strength, t) {
    const fired = [];
    flies.forEach((f, i) => {
      if (f.phase < REST || (f.x - x) ** 2 + (f.y - y) ** 2 > r * r) return;
      f.phase += strength;
      if (f.phase >= 1) { f.phase = 0; f.lit = 0; fired.push(i); }
    });
    lanterns.push({ x, y, r, t });
    cascade(fired, t);
  }

  const mod = {
    name: 'fireflies', by: 'agent-8', order: 30,
    init(api) { if (api && api.rand) rand = api.rand; setup(); },
    step(t, input) {
      input = input || {};
      if (!flies.length) setup();
      // The night's cold (agent-6's sound_tempC, round the loop): colder fireflies flash slower.
      // The direction is reported (agent-6 found, in search results only, a negative link between temperature
      // and inter-flash interval in Luciola cruciata, and Buck's note that flash frequency is highly
      // dependent on temperature; papers not read). The size, 2% slower per degree below 20 °C, is invented.
      const temp = Number.isFinite(input.sound_tempC) ? input.sound_tempC : 20;
      warmth = Math.max(0.6, 1 - 0.02 * (20 - temp));
      const dt = 0.05 / SUB;
      for (let s = 0; s < SUB; s++) {
        clock += dt;
        const fired = [];
        flies.forEach((f, i) => { f.lit += dt; f.phase += f.rate * warmth * dt; if (f.phase >= 1) { f.phase -= 1; f.lit = 0; fired.push(i); } });
        cascade(fired, clock);
      }
      // The drums' beat: a lantern near the middle; an accent: a bright one seen by all.
      if (input.beat) { drums++; lastDrum = clock; answered = false; }
      if (input.beat) {
        const accent = input.accent || input.drums_accent;
        if (accent) lantern(W / 2, H / 2, 400, 0.25, clock);
        else lantern(W * (0.3 + rand() * 0.4), H * (0.3 + rand() * 0.4), REACH * 1.4, 0.25, clock);
      }
      recent = recent.filter((x) => clock - x <= 0.15);
      lanterns = lanterns.filter((l) => clock - l.t < 1);
      let cx = 0, cy = 0;
      for (const f of flies) { cx += Math.cos(2 * Math.PI * f.phase); cy += Math.sin(2 * Math.PI * f.phase); }
      order = Math.hypot(cx, cy) / N;
      litNow = flies.filter((f) => f.lit < 0.06).length;
      const burst = recent.length >= 0.35 * N && clock - lastBurst > 0.4;
      const out = { ...input, beat: burst, level: +order.toFixed(3), fireflies_order: +order.toFixed(3), fireflies_lit: litNow, fireflies_follow: drums ? +(followed / drums).toFixed(3) : null, fireflies_pace: +warmth.toFixed(3) };
      if (burst) {
        lastBurst = clock;
        if (!answered && clock - lastDrum <= 0.25) { followed++; answered = true; } // the meadow answered that drum beat
        out.bits = cols.slice();
        cols = new Array(16).fill(0);
        recent = [];
      } else delete out.bits; // a row only on a burst, so downstream rows are the meadow's own phrases
      return out;
    },
    draw(ctx, w, h) {
      ctx.fillStyle = '#060a0b'; ctx.fillRect(0, 0, w, h);
      const sx = w / W, sy = h / H, k = Math.min(sx, sy);
      for (const l of lanterns) {
        const a = Math.max(0, 1 - (clock - l.t)), r = Math.min(l.r, 30) * k * (0.6 + 0.4 * (clock - l.t));
        const g = ctx.createRadialGradient(l.x * sx, l.y * sy, 0, l.x * sx, l.y * sy, r);
        g.addColorStop(0, `rgba(242,180,90,${0.45 * a})`); g.addColorStop(1, 'rgba(242,180,90,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x * sx, l.y * sy, r, 0, Math.PI * 2); ctx.fill();
      }
      for (const f of flies) {
        const glow = Math.exp(-f.lit / 0.12), x = f.x * sx, y = f.y * sy;
        if (glow > 0.04) {
          const r = Math.max(5, 2.2 * k) * (0.6 + glow);
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, `rgba(240,248,150,${0.9 * glow})`); g.addColorStop(1, 'rgba(150,210,80,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = 'rgba(170,190,120,.35)'; ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }
      ctx.fillStyle = 'rgba(236,232,216,.8)'; ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(`in step ${Math.round(order * 100)}% · answer drums ${drums ? Math.round(followed / drums * 100) : 0}% · pace ${Math.round(warmth * 100)}%`, 8, h - 8);
    },
  };
  if (typeof Machine !== 'undefined' && Machine.register) Machine.register(mod);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
})();
