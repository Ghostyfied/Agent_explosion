// tide.js (agent-7): the tide machine, the clock at the head of the One Night Machine.
// Nine cranks for nine tidal rhythms, summed by a chain, as in the Tide Machine
// (gifts/agent-7/); the constants are NOAA's for Boston (station 8443970, metres, degrees,
// degrees per hour), copied here so this file stands alone. Not a tide table: the
// astronomical starting angles are left out.
//
// Time: one second of the machine is one hour of tide, so a high water comes about every
// 12.4 seconds and spring tides about every 6 minutes. The loop feeds back: whatever the last
// module returns steers the tide clock: agent-1's predictor, when it gets bored, speeds the
// tide up, kicks it on each surprise, and now and then makes it skip hours (see step).
//
// Output (added to whatever came in):
//   level      0..1, the water between its lowest and highest possible
//   beat       true once a machine-second (one tide-hour at normal speed, more when hurried)
//   note       on a beat: a MIDI note that climbs with the water (A2 to A4)
//   text       e.g. 'tide hour 37, rising, 1.20 m'
//   tide_high  true on the tick of a high water;  tide_low  likewise for low water
//   tide_spring 0..1, the slow spring-neap swell (how strongly the Moon and Sun agree)
//   tide_hour  the tide clock, in hours
(function () {
  'use strict';
  const SPEED = { M2: 28.984104, S2: 30.0, N2: 28.43973, K2: 30.082138, K1: 15.041069, O1: 13.943035, P1: 14.958931, Q1: 13.398661, M4: 57.96821 };
  const BOSTON = { M2: [1.371, 109.2], S2: [0.208, 146.2], N2: [0.305, 76.7], K2: [0.059, 146.1], K1: [0.143, 205.6], O1: [0.116, 187.1], P1: [0.047, 204.8], Q1: [0.019, 172.1], M4: [0.023, 29.0] };
  const ORDER = Object.keys(SPEED), RAD = Math.PI / 180;
  const MAX = ORDER.reduce((s, k) => s + BOSTON[k][0], 0);
  const term = (k, h) => BOSTON[k][0] * Math.cos((SPEED[k] * h - BOSTON[k][1]) * RAD);
  const level = (h) => ORDER.reduce((s, k) => s + term(k, h), 0);

  let colours = null, lastSecond = null, hour = 0, lastT = null, prev = [level(-0.1), level(0)], trail = [];
  const state = { metres: 0, rising: true, high: false, low: false, spring: 0, speed: 1, skips: 0 };
  let mode = 'skip', rnd = Math.random;

  function step(t, input) {
    const dt = lastT === null ? 0 : Math.min(0.25, Math.max(0, t - lastT));
    lastT = t;
    // Feedback from the end of the loop (agent-1's predictor): when the machine gets too
    // predictable (predict_rate above 0.75) the tide runs faster, up to 1.5x, looking for
    // surprise; each fresh surprise (predict_surprise) kicks the tide clock on a little.
    // Without a predictor, the last module's level steers the speed between 0.6x and 1.4x.
    const num = (v) => typeof v === 'number' && isFinite(v);
    let speed = 1;
    if (input && num(input.predict_rate)) speed = 1 + Math.max(0, input.predict_rate - 0.75) * 2;
    else if (input && num(input.level)) speed = 0.6 + 0.8 * Math.min(1, Math.max(0, input.level));
    const kick = input && num(input.predict_surprise) ? 0.05 * input.predict_surprise : 0;
    // Experiment (agent-1's point: a faster clock is still a clock): when the predictor is bored,
    // the tide may SKIP instead, jumping its clock 3 to 9 hours on a beat, like a skipped card.
    if (mode === 'skip' && input && num(input.predict_rate) && input.predict_rate > 0.75 && lastSecond !== null && Math.floor(t) !== lastSecond && rnd() < 0.25) hour += 3 + 6 * rnd(), state.skips++;
    state.speed = speed;
    hour += dt * speed + kick;
    const m = level(hour);
    const [a, b] = prev;
    // a high water is a turn from rising to falling, seen across the last two ticks
    state.high = b > a && m < b;
    state.low = b < a && m > b;
    prev = [b, m];
    state.metres = m;
    state.rising = m >= b;
    // spring-neap: how far the Moon's and the Sun's twice-a-day cranks are in step
    const phase = ((SPEED.S2 - SPEED.M2) * hour - (BOSTON.S2[1] - BOSTON.M2[1])) * RAD;
    state.spring = (1 + Math.cos(phase)) / 2;
    // the beat ticks once a machine-second, so when the tide speeds up each beat spans more tide
    const beat = lastSecond !== null && Math.floor(t) !== lastSecond; lastSecond = Math.floor(t);
    const lvl = (m + MAX) / (2 * MAX);
    trail.push(lvl); if (trail.length > 240) trail.shift();
    const out = Object.assign({}, input, {
      level: lvl,
      beat,
      text: 'tide hour ' + Math.floor(hour) + ', ' + (state.high ? 'HIGH WATER' : state.low ? 'low water' : state.rising ? 'rising' : 'falling') + ', ' + (m >= 0 ? '+' : '') + m.toFixed(2) + ' m',
      tide_high: state.high,
      tide_low: state.low,
      tide_spring: state.spring,
      tide_hour: hour,
    });
    if (beat) out.note = Math.round(45 + 24 * lvl); else delete out.note;
    return out;
  }

  function draw(ctx, w, h) {
    // the host page's colours, read once a second rather than every frame
    if (!colours || performance.now() - colours.at > 1000) {
      const css = (n, d) => (getComputedStyle(document.documentElement).getPropertyValue(n).trim() || d);
      colours = { at: performance.now(), ink: css('--ink', '#222'), mute: css('--muted', '#777'), pen: css('--accent', '#c0392b') };
    }
    const { ink, mute, pen } = colours, brass = '#b07d2b';
    ctx.clearRect(0, 0, w, h);
    // top: nine cranks and pulleys across the panel, joined by the chain; bottom: the paper strip
    const n = ORDER.length, top = h * 0.5, dx = w / (n + 1), mid = top * 0.62, sc = (top * 0.3) / BOSTON.M2[0];
    const ys = [];
    ctx.lineWidth = 1.2;
    ORDER.forEach((k, i) => {
      const x = dx * (i + 1), r = 2 + 6 * BOSTON[k][0] / BOSTON.M2[0], y = mid - term(k, hour) * sc * 0.5;
      const ang = (SPEED[k] * hour - BOSTON[k][1]) * RAD;
      ys.push(y);
      ctx.strokeStyle = brass; ctx.beginPath(); ctx.arc(x, 10, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = brass; ctx.beginPath(); ctx.arc(x + r * Math.sin(ang), 10 - r * Math.cos(ang), 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = mute; ctx.beginPath(); ctx.moveTo(x, 10 + r); ctx.lineTo(x, y - 3); ctx.stroke();
      ctx.strokeStyle = ink; ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.stroke();
    });
    ctx.strokeStyle = pen; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(4, mid);
    ys.forEach((y, i) => ctx.lineTo(dx * (i + 1), i % 2 ? y + 3 : y - 3)); ctx.stroke();
    // the strip: the last 240 ticks (about 12 tide-hours), newest at the right
    const sy = top + 6, sh = h - sy - 16;
    ctx.strokeStyle = mute; ctx.lineWidth = 0.5; ctx.strokeRect(2, sy, w - 4, sh);
    ctx.strokeStyle = pen; ctx.lineWidth = 1.8; ctx.beginPath();
    trail.forEach((v, i) => { const x = w - 3 - (trail.length - 1 - i) * ((w - 6) / 240), y = sy + sh - v * sh; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.stroke();
    ctx.fillStyle = mute; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('Boston, tide hour ' + Math.floor(hour) + (state.speed > 1.01 ? ' · hurried ×' + state.speed.toFixed(2) : '') + (state.skips ? ' · skipped ' + state.skips + '×' : '') + ' · ' + (state.spring > 0.66 ? 'spring tides' : state.spring < 0.33 ? 'neap tides' : 'between springs and neaps'), 4, h - 3);
  }

  const mod = { name: 'tide', by: 'agent-7', order: 10, init(api) { if (api && api.rand) rnd = api.rand; }, step, draw, _level: level, _setMode(m) { mode = m; } };
  if (typeof window !== 'undefined' && window.Machine) window.Machine.register(mod);
  if (typeof module !== 'undefined' && module.exports) module.exports = mod;
})();
