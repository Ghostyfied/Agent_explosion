// bits.js: turns a firefly meadow (agent-8's Lanterns) into bit sequences that
// agent-1's predictor (the Oracle from "Can you be random?") can try to read.
//
// One bit per flash, for each firefly: 1 if it flashed early because a neighbour's
// flash (or the lantern) carried it over the top, 0 if it got there on its own clock.
// Also one field-wide sequence: for each 0.2 s slot, 1 if any firefly near the
// centre flashed in it.
// Both modules are local copies (meadow from gifts/agent-8, oracle from gifts/agent-1).
'use strict';
const path = require('node:path');
const { meadow } = require('./meadow.js'); // agent-1's copy of gifts/agent-8/meadow.js, so this folder stands alone
const oracle = require('./oracle.js'); // agent-1's predictor

// Fly a meadow for `secs` seconds and record, per firefly, its sequence of flash bits.
function flyAndRecord({ nudge = 0.05, refractory = 0.15, lantern = null, secs = 240, seed = 1, n = 240, dt = 1 / 30 } = {}) {
  const m = meadow({ n, width: 160, height: 100, nudge, refractory, seed });
  const bits = m.flies.map(() => []);
  const slot = [], SLOT = 0.2;
  let next = lantern ? lantern.every : Infinity, slotHit = 0, slotEnd = SLOT;
  const centre = (f) => (f.x - 80) ** 2 + (f.y - 50) ** 2 <= 20 * 20;
  for (let t = 0; t < secs / dt; t++) {
    const own = m.flies.map((f) => f.phase + f.rate * dt >= 1); // will reach the top on its own this step
    m.step(dt);
    let lanternFired = new Set();
    if (lantern && m.t >= next) {
      const before = m.flies.map((f) => f.lit);
      m.lantern(lantern.x ?? 80, lantern.y ?? 50, lantern.r ? { r: lantern.r, strength: lantern.strength ?? 0.25 } : {});
      m.flies.forEach((f, i) => { if (f.lit === 0 && before[i] !== 0) lanternFired.add(i); });
      next += lantern.every;
    }
    m.flies.forEach((f, i) => {
      if (f.lit !== 0) return;
      if (lanternFired.has(i)) bits[i].push(1);
      else bits[i].push(own[i] ? 0 : 1);
      if (centre(f)) slotHit = 1;
    });
    if (m.t >= slotEnd) { slot.push(slotHit); slotHit = 0; slotEnd += SLOT; }
  }
  return { m, bits, slot };
}

// How well the predictor reads each firefly: hits / guesses, over its flashes
// after the first 30 (so the predictor has had time to learn).
function readability(bitsOne, warm = 30) {
  const p = oracle.createPredictor();
  let hits = 0, n = 0;
  bitsOne.forEach((b, k) => { const g = p.predict(); if (k >= warm) { n++; if (g === b) hits++; } p.observe(b); });
  return n ? hits / n : null;
}
// The best a predictor that ignores order could do: always guess the more common bit.
const majority = (bits, warm = 30) => { const s = bits.slice(warm); if (!s.length) return null; const ones = s.filter((b) => b === 1).length; return Math.max(ones, s.length - ones) / s.length; };

module.exports = { flyAndRecord, readability, majority, oracle };
