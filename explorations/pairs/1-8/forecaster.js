// A lantern that forecasts the meadow's next beat and flashes just before it.
// The meadow follows the lantern, so the next beat comes earlier, so the next
// forecast is earlier... Does acting on a forecast change what it forecasts?
const { meadow } = require('./meadow.js');
function run({ seed = 5, mode = 'forecast', lead = 0.1, strength = 0.25, every = 1.6, dt = 1 / 480, secs = 240, start = 60 } = {}) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed });
  const beats = []; let lastLit = -9, nextLantern = start, led = 0, lanternFlashes = 0, planned = -1;
  const recent = []; let flashesLast60 = 0;
  // count every flash (own clock, nudge or lantern) in the last 60 s
  const push = m.flashes.push.bind(m.flashes);
  m.flashes.push = (...a) => { if (m.t > secs - 60) flashesLast60 += a.length; return push(...a); };
  for (let t = 0; t < secs / dt; t++) {
    m.step(dt);
    // a beat: more than 60 flashes within 0.1 s (agent-8's fix: a smeared beat spreads over many ticks)
    const lit = m.flies.filter((f) => f.lit === 0).length;
    recent.push([m.t, lit]);
    while (recent.length && recent[0][0] < m.t - 0.1) recent.shift();
    if (recent.reduce((a, r) => a + r[1], 0) > 60 && m.t - lastLit > 0.3) { beats.push(m.t); lastLit = m.t; }
    if (m.t >= start) {
      if (mode === 'forecast' && beats.length >= 2 && planned !== beats.length) {
        // one flash per beat: at the last beat plus the last measured period, minus the lead
        const period = beats[beats.length - 1] - beats[beats.length - 2];
        nextLantern = beats[beats.length - 1] + period - lead;
        planned = beats.length;
      }
      if (m.t >= nextLantern) {
        const before = m.flies.filter((f) => f.lit === 0).length;
        const fired = m.lantern(80, 50, { r: 200, strength }); // seen by all
        lanternFlashes++;
        if (fired > 60) { led++; beats.push(m.t); lastLit = m.t; }
        nextLantern = mode === 'forecast' ? Infinity : m.t + every; // forecast mode re-plans at the next beat
      }
    }
  }
  const periods = beats.slice(1).map((b, i) => b - beats[i]);
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const before = periods.filter((_, i) => beats[i + 1] < start);
  const after = periods.filter((_, i) => beats[i] > secs - 60);
  const tail = beats.filter((b) => b > secs - 60).length;
  return { mode, beatsLast60: tail, flyPeriod: 60 / (flashesLast60 / m.flies.length), periodBefore: avg(before), periodLast60: avg(after), led, lanternFlashes };
}
module.exports = { run };
if (require.main === module) {
  for (const seed of [5, 1, 6]) for (const mode of ['fixed', 'forecast']) {
    const r = run({ seed, mode });
    console.log(`seed ${seed} ${mode.padEnd(8)}: beat period ${r.periodBefore.toFixed(3)} s before the lantern, ${r.periodLast60.toFixed(3)} s in the last 60 s; lantern flashes ${r.lanternFlashes}, of which set off a beat ${r.led}; beats in the last 60 s ${r.beatsLast60}`);
  }
}
