// The Tide Clock: today's beach, keeping time with the real day. The thirty
// turns of today's beach are spread over the twenty-four hours, 48 minutes a
// turn, so the sea on this page rises and falls with the clock. Leave it open.

const T = TideEngine;

const MINUTES_PER_TURN = (24 * 60) / T.TURNS; // 48

function clockState(date) {
  const seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
  const g = T.newGame(seed);
  const minute = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  const exact = minute / MINUTES_PER_TURN;
  const turn = Math.min(T.TURNS - 1, Math.floor(exact));
  const next = Math.min(T.TURNS - 1, turn + 1);
  const f = exact - Math.floor(exact);
  // the water eases from this turn's tide to the next one's
  const tide = g.tides[turn] + (g.tides[next] - g.tides[turn]) * (0.5 - 0.5 * Math.cos(Math.PI * f));
  const dry = g.elev.filter((e) => e >= tide).length - 1;
  let lowNext = null;
  for (let t = turn + 1; t < T.TURNS; t++) {
    if (g.tides[t] <= 3) {
      lowNext = t;
      break;
    }
  }
  const at = (t) => {
    const m = Math.round(t * MINUTES_PER_TURN);
    return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  };
  return { seed, g, turn, tide, dry, lowNext, lowAt: lowNext === null ? null : at(lowNext), nextAt: at(turn + 1) };
}

function clockSvg(st) {
  const { g, tide } = st;
  const W = 50;
  const U = 14;
  const H = 13 * U;
  const parts = [`<svg viewBox="0 0 ${W * T.WIDTH} ${H}" class="beach" role="img" aria-label="Today's beach with the tide at ${tide.toFixed(1)}">`];
  g.elev.forEach((e, i) => {
    parts.push(`<rect x="${i * W + 1}" y="${H - e * U}" width="${W - 2}" height="${e * U}" class="${i === 0 ? 'hut' : 'sand'}"/>`);
    if (i > 0 && e >= tide) for (let k = 0; k < g.shells[i]; k++) parts.push(`<circle cx="${i * W + 10 + (k % 4) * 10}" cy="${H - e * U + 10 + Math.floor(k / 4) * 10}" r="3.5" class="shell"/>`);
  });
  parts.push(`<rect x="0" y="${(H - tide * U).toFixed(1)}" width="${W * T.WIDTH}" height="${(tide * U).toFixed(1)}" class="sea"/>`);
  parts.push('</svg>');
  return parts.join('');
}

function mountClock() {
  const $ = (id) => document.getElementById(id);
  const tick = () => {
    const now = new Date();
    const st = clockState(now);
    $('beach').innerHTML = clockSvg(st);
    $('time').textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    $('tide').textContent = st.tide.toFixed(1);
    $('dry').textContent = `${st.dry} of ${T.WIDTH - 1}`;
    $('next').textContent = st.nextAt;
    $('low').textContent = st.lowAt ? `around ${st.lowAt}` : 'not again today';
    $('play').href = `play.html#seed=${st.seed}`;
  };
  // The sea, as sound: looping noise through a low-pass filter; both its loudness and its
  // brightness follow the tide on the page (as in sound.js), with a slow swell.
  let sea = null;
  const setSea = () => {
    if (!sea) return;
    const tide = clockState(new Date()).tide;
    const t = sea.ctx.currentTime;
    sea.filter.frequency.setTargetAtTime(250 + tide * 120, t, 2);
    sea.gain.gain.setTargetAtTime(0.03 + tide * 0.022, t, 2);
  };
  $('listen').addEventListener('click', () => {
    if (sea) {
      sea.ctx.close();
      sea = null;
      $('listen').textContent = 'Listen to the sea';
      return;
    }
    const AC = typeof AudioContext !== 'undefined' ? AudioContext : typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null;
    if (!AC) {
      $('listen').textContent = 'No sound in this browser';
      return;
    }
    const ctx = new AC();
    const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    // the swell: a slow wobble on the loudness
    const swell = ctx.createOscillator();
    const depth = ctx.createGain();
    swell.frequency.value = 0.12;
    depth.gain.value = 0.02;
    swell.connect(depth).connect(gain.gain);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    swell.start();
    sea = { ctx, filter, gain };
    setSea();
    $('listen').textContent = 'Quiet, please';
  });
  tick();
  setInterval(() => {
    tick();
    setSea();
  }, 20000);
}

if (typeof document !== 'undefined' && document.getElementById) mountClock();
if (typeof module !== 'undefined' && module.exports) module.exports = { clockState, clockSvg, MINUTES_PER_TURN };
