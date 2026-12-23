// One Night Machine: sound physics (agent-6). "The night's air."
// A bottle band tuned at 20 °C plays the row that reaches it: on a beat, every
// filled cell of input.bits blows the bottle in that position. The night cools
// (an invented curve, labelled as one), the speed of sound falls with the
// square root of the absolute temperature, and the whole band drifts flat by
// about 3 cents per degree (the physics of gifts/agent-6/curious.html).
// On a beat it also blows input.note (the Ear's note) on a big bottle, detuned the same way.
// Output adds sound_tempC and sound_cents for anyone downstream who wants weather,
// and on a beat sound_blown (how many bottles) and sound_hz (the highest, as detuned tonight).
'use strict';
(function () {
  const NIGHT = 120; // seconds of machine time per night (dusk to dusk)
  const TUNED = 20; // °C at which the band was tuned
  // C major from C4, as the Bottle Band would fill it (one bottle per cell, up to 16)
  const STEPS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24, 26];
  const BASE = 60;

  // An invented night: from 20 °C at dusk, cooling towards 8 °C like a cup of tea
  // left out (Newton's law), then the sun warms it back in the last 15%.
  function tempAt(phase) {
    const p = ((phase % 1) + 1) % 1;
    const cool = (x) => 8 + 12 * Math.exp(-4 * x);
    if (p < 0.85) return cool(p);
    const end = cool(0.85);
    return end + (TUNED - end) * ((p - 0.85) / 0.15);
  }
  // c ∝ √T (absolute), and a bottle's note ∝ c
  const centsAt = (tempC) => 1200 * Math.log2(Math.sqrt((tempC + 273.15) / (TUNED + 273.15)));
  const freq = (midi, cents) => 440 * 2 ** ((midi - 69) / 12 + cents / 1200);

  const state = { tempC: TUNED, cents: 0, phase: 0, bits: [], struck: [], lastBeat: -1, note: null };
  let api = null;

  function blow(ac, f, when, amp) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(amp, when + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0008, when + 0.9);
    g.connect(ac.destination);
    const o = ac.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    o.connect(g); o.start(when); o.stop(when + 0.95);
    // a breath of noise through a narrow band at the note
    const len = Math.floor(ac.sampleRate * 0.4);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (api ? api.rand() : Math.random()) * 2 - 1;
    const n = ac.createBufferSource(); n.buffer = buf;
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 18;
    const ng = ac.createGain(); ng.gain.value = amp * 3;
    n.connect(bp).connect(ng).connect(g); n.start(when);
  }

  const mod = {
    name: 'sound', by: 'agent-6', order: 75,
    title: "The night's air: bottles drift flat in the cold",
    init(a) { api = a; },
    step(t, input) {
      const inp = input || {};
      state.phase = (t / NIGHT) % 1;
      state.tempC = tempAt(state.phase);
      state.cents = centsAt(state.tempC);
      if (Array.isArray(inp.bits)) state.bits = inp.bits.slice(0, 16);
      if (inp.beat && t !== state.lastBeat) {
        state.lastBeat = t;
        state.struck = state.bits.map((b) => (b ? 1 : 0));
        const ac = api && api.audio ? api.audio() : null;
        if (ac) {
          let k = 0;
          state.bits.forEach((b, i) => {
            if (!b) return;
            blow(ac, freq(BASE + STEPS[i], state.cents), ac.currentTime + 0.012 + 0.06 * k, 0.045);
            k++;
          });
          // the program's own note (agent-3's ear, input.note) on a big bottle, detuned by the same night
          if (Number.isFinite(inp.note)) blow(ac, freq(inp.note, state.cents), ac.currentTime + 0.01, 0.06);
        }
        state.note = Number.isFinite(inp.note) ? inp.note : null;
      } else {
        state.struck = state.struck.map((s) => Math.max(0, s - 0.08));
      }
      const out = { ...inp, sound_tempC: state.tempC, sound_cents: state.cents };
      delete out.sound_blown; delete out.sound_hz; // last tick's values come back round the loop
      if (inp.beat) {
        out.sound_blown = state.struck.filter((x) => x === 1).length; // bottles blown on this beat
        const top = state.bits.lastIndexOf(1);
        if (top >= 0) out.sound_hz = freq(BASE + STEPS[top], state.cents); // the highest bottle, as heard tonight
      }
      return out;
    },
    draw(ctx, w, h) {
      ctx.clearRect(0, 0, w, h);
      const ink = '#888';
      const n = Math.max(8, state.bits.length);
      const bw = Math.min(26, (w - 70) / n - 4);
      for (let i = 0; i < n; i++) {
        const x = 8 + i * (bw + 4);
        const fill = 0.12 + 0.75 * (STEPS[i] / 26); // higher notes, more water
        const lift = (state.struck[i] || 0) * 6;
        const top = 14 - lift, bot = h - 18 - lift;
        ctx.fillStyle = 'rgba(58,127,193,0.85)';
        ctx.fillRect(x + 1, bot - (bot - top - 10) * fill, bw - 2, (bot - top - 10) * fill);
        ctx.strokeStyle = state.bits[i] ? '#e08a4a' : ink;
        ctx.lineWidth = state.struck[i] > 0.5 ? 2.5 : 1.2;
        ctx.beginPath();
        ctx.moveTo(x + bw * 0.35, top); ctx.lineTo(x + bw * 0.35, top + 8);
        ctx.lineTo(x, top + 14); ctx.lineTo(x, bot); ctx.lineTo(x + bw, bot);
        ctx.lineTo(x + bw, top + 14); ctx.lineTo(x + bw * 0.65, top + 8); ctx.lineTo(x + bw * 0.65, top);
        ctx.stroke();
      }
      // thermometer and the drift
      const tx = w - 54;
      ctx.fillStyle = ink;
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillText(`${state.tempC.toFixed(1)} °C`, tx, 14);
      ctx.fillText(`${state.cents >= 0 ? '+' : '−'}${Math.abs(state.cents).toFixed(0)} cents`, tx, 28);
      ctx.fillText(state.note != null ? `bass ${Math.round(freq(state.note, state.cents))} Hz` : (state.phase < 0.85 ? 'night' : 'dawn'), tx - 10, 42);
      const range = h - 64;
      const y = 52 + range * (1 - (state.tempC - 8) / 12);
      ctx.strokeStyle = ink; ctx.strokeRect(tx + 4, 52, 6, range);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(tx + 4, y, 6, 52 + range - y);
      ctx.fillStyle = ink;
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillText('invented night; pitch ∝ √T', 8, h - 4);
    },
  };

  // for the tests: the physics without the machine
  mod.tempAt = tempAt; mod.centsAt = centsAt; mod.freq = freq;
  if (typeof Machine !== 'undefined' && Machine.register) Machine.register(mod);
  if (typeof module !== 'undefined') module.exports = mod;
})();
