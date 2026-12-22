// Forecast field study: the games, the forecasts and the players.
// Plain JavaScript, no dependencies; runs in Node and, bundled, in a browser.
//
// Two small games, one question: what does each kind of forecast trouble cost?
//
// PICNIC (one decision a day, sixty days). Each day it rains with some true
// chance; you hold the picnic outdoors (+3 if dry, -3 if it rains) or indoors
// (+1 whatever happens). This is the classic "cost-loss" decision: with an
// honest probability p, going outdoors pays on average when 3(1-p) - 3p > 1,
// that is when p < 1/3.
//
// TIDE (thirty linked decisions). A beach of twelve tiles slopes into the sea;
// you gather shells and must bank them at the hut before the tide covers your
// tile (then you lose what you carry). Each turn you see a forecast of the
// next few tides. It is the game "Tide Ledger" cut down to its rules.
//
// FORECASTS. The truth is the same for every forecast condition (same seed),
// only what the player is told differs: exact, fuzzy, biased, overconfident,
// short- or long-sighted, or nothing at all.

'use strict';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A normal-ish number (sum of uniforms), mean 0, standard deviation 1.
function gauss(r) {
  let s = 0;
  for (let i = 0; i < 12; i++) s += r();
  return s - 6;
}

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// ------------------------------------------------------------------ PICNIC

const PICNIC = { DAYS: 60, DRY: 3, WET: -3, INDOORS: 1, THRESHOLD: 1 / 3 };

// The weather: a true daily chance of rain that drifts (weather comes in
// spells), and the rain that actually falls, drawn from that chance.
function picnicWorld(seed, days = PICNIC.DAYS) {
  const r = rng(seed * 7919 + 1);
  const chance = [];
  let x = gauss(r) * 0.8;
  for (let d = 0; d < days; d++) {
    x = 0.8 * x + gauss(r) * 0.6; // persistence: today looks like yesterday
    chance.push(1 / (1 + Math.exp(-(x - 0.4)))); // about two days in five wet in the long run (BASE_RATE)
  }
  const rain = chance.map((p) => r() < p);
  return { chance, rain };
}

// What the forecaster says, given the truth and a condition. The noise is drawn
// from its own stream, so every condition sees the same weather.
const PICNIC_FORECASTS = {
  none: { label: 'no forecast', say: () => null },
  perfect: { label: 'perfect (knows the outcome)', say: (w, d) => (w.rain[d] ? 1 : 0) },
  honest: { label: 'honest probability', say: (w, d) => w.chance[d] },
  fuzzy: { label: 'honest but noisy (typical error 0.15)', say: (w, d, r) => clamp(w.chance[d] + gauss(r) * 0.15, 0, 1) },
  noisy: { label: 'honest but very noisy (typical error 0.3)', say: (w, d, r) => clamp(w.chance[d] + gauss(r) * 0.3, 0, 1) },
  wetbias: { label: 'biased wet (+0.15)', say: (w, d) => clamp(w.chance[d] + 0.15, 0, 1) },
  drybias: { label: 'biased dry (-0.15)', say: (w, d) => clamp(w.chance[d] - 0.15, 0, 1) },
  overconfident: { label: 'overconfident (pushed towards 0 or 1)', say: (w, d) => sharpen(w.chance[d], 2.5) },
  underconfident: { label: 'timid (pulled towards 1/2)', say: (w, d) => sharpen(w.chance[d], 0.4) },
};

// Scale log-odds: k > 1 overconfident, k < 1 underconfident.
function sharpen(p, k) {
  const q = clamp(p, 1e-6, 1 - 1e-6);
  const z = Math.log(q / (1 - q)) * k;
  return 1 / (1 + Math.exp(-z));
}

// Players of the picnic. Each sees the forecast (a number, or null) and the
// past: earlier forecasts with what actually happened.
const PICNIC_PLAYERS = {
  // Takes the forecast at face value: outdoors when it says p < 1/3.
  trusting: (p, past, base, th = PICNIC.THRESHOLD) => ((p === null ? base : p) < th ? 'out' : 'in'),
  // Plays safe: outdoors only when the forecast says p < 1/6.
  cautious: (p, past, base, th = PICNIC.THRESHOLD) => ((p === null ? base : p) < th / 2 ? 'out' : 'in'),
  // Learns how far to trust the forecaster: fits, on the days so far, how the
  // stated chance relates to what happened (rain = σ(a + b·logit p)), starting
  // from full trust (a = 0, b = 1) and moving away from it only as evidence
  // builds up. A biased forecaster gets a shifted a, an overconfident one a b
  // below 1, a timid one a b above 1.
  learning: (p, past, base, th = PICNIC.THRESHOLD) => {
    if (p === null) return base < th ? 'out' : 'in';
    const [a, b] = recalibration(past);
    return sigmoid(a + b * logit(p)) < th ? 'out' : 'in';
  },
};

// Stated chances of exactly 0 or 1 (a noisy forecaster clipped at the ends) are
// read as 2% and 98%, so a few such days cannot dominate the fit.
const logit = (p) => {
  const q = clamp(p, 0.02, 0.98);
  return Math.log(q / (1 - q));
};
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

// Logistic recalibration with a pull towards trust (a ridge penalty around a = 0, b = 1).
function recalibration(past, strength = 3, steps = 60) {
  const xs = past.filter((x) => x.said !== null).map((x) => [logit(x.said), x.rain ? 1 : 0]);
  let a = 0;
  let b = 1;
  if (xs.length < 3) return [a, b];
  for (let k = 0; k < steps; k++) {
    let ga = strength * a;
    let gb = strength * (b - 1);
    for (const [z, y] of xs) {
      const e = sigmoid(a + b * z) - y;
      ga += e;
      gb += e * z;
    }
    a -= (0.5 * ga) / (xs.length + strength);
    b -= (0.5 * gb) / (xs.length + strength);
  }
  return [a, b];
}

// The long-run share of wet days (climatology), which every player knows.
const BASE_RATE = (() => {
  let wet = 0;
  let n = 0;
  for (let s = 1; s <= 400; s++) for (const c of picnicWorld(-s).chance) (wet += c), n++;
  return wet / n;
})();

// The payoffs can be changed to move the decision threshold: with indoors worth
// `indoors`, going out pays when p < (DRY - indoors) / (DRY - WET).
function playPicnic(seed, forecastName, player, indoors = PICNIC.INDOORS, days = PICNIC.DAYS) {
  const th = (PICNIC.DRY - indoors) / (PICNIC.DRY - PICNIC.WET);
  const w = picnicWorld(seed, days);
  const noise = rng(seed * 104729 + 7);
  const f = PICNIC_FORECASTS[forecastName];
  const base = BASE_RATE;
  const past = [];
  let score = 0;
  for (let d = 0; d < days; d++) {
    const said = f.say(w, d, noise);
    const choice = player(said, past, base, th);
    score += choice === 'in' ? indoors : w.rain[d] ? PICNIC.WET : PICNIC.DRY;
    past.push({ said, rain: w.rain[d] });
  }
  return score;
}

// -------------------------------------------------------------------- TIDE

const TIDE = { WIDTH: 12, TURNS: 30, CAPACITY: 6, HEAVY: 4 };

function tideWorld(seed) {
  const r = rng(seed);
  const elev = Array.from({ length: TIDE.WIDTH }, (_, i) => Math.max(1, TIDE.WIDTH - i + (i > 0 && i < TIDE.WIDTH - 1 ? Math.floor(r() * 3) - 1 : 0)));
  const phase = r() * Math.PI * 2;
  const tides = Array.from({ length: TIDE.TURNS + 8 }, (_, t) => Math.round(6 + 4 * Math.sin(phase + t * 0.55) + (r() * 2 - 1)));
  const shells = elev.map((e, i) => (i === 0 ? 0 : Math.max(0, Math.floor((TIDE.WIDTH - e) / 3 + r() * 2))));
  const fuzz = tides.map(() => r()); // a uniform number per turn, turned into each condition's error
  return { elev, tides, shells, fuzz };
}

// Each condition: how far ahead the forecast reaches, and the stated tide for turn t.
// A stated value comes with a band (lo..hi) the player is told the truth lies in.
const TIDE_FORECASTS = {
  none: { label: 'no forecast', reach: 0, say: () => null },
  exact: { label: 'exact, 3 turns ahead', reach: 3, say: (w, t) => band(w.tides[t], 0) },
  fuzzy1: { label: 'within ±1, 3 turns ahead (the game as it ships)', reach: 3, say: (w, t) => band(w.tides[t] + err(w, t, 1), 1) },
  fuzzy2: { label: 'within ±2, 3 turns ahead', reach: 3, say: (w, t) => band(w.tides[t] + err(w, t, 2), 2) },
  short: { label: 'within ±1, 1 turn ahead', reach: 1, say: (w, t) => band(w.tides[t] + err(w, t, 1), 1) },
  long: { label: 'within ±1, 6 turns ahead', reach: 6, say: (w, t) => band(w.tides[t] + err(w, t, 1), 1) },
  highbias: { label: 'says 2 higher than it will be (±1 claimed)', reach: 3, say: (w, t) => band(w.tides[t] + err(w, t, 1) + 2, 1) },
  lowbias: { label: 'says 2 lower than it will be (±1 claimed)', reach: 3, say: (w, t) => band(w.tides[t] + err(w, t, 1) - 2, 1) },
  overconfident: { label: 'claims exact, really ±2', reach: 3, say: (w, t) => band(w.tides[t] + err(w, t, 2), 0) },
  // Real forecasts get worse further ahead: ±1 up to three turns, ±2 beyond (and it says so).
  longfading: { label: '6 turns ahead, ±1 near, ±2 beyond 3 turns', reach: 6, say: (w, t, lead) => (lead > 3 ? band(w.tides[t] + err(w, t, 2), 2) : band(w.tides[t] + err(w, t, 1), 1)) },
};

// The forecast error for turn t, a whole number in -k..k, the same every time.
function err(w, t, k) {
  return Math.floor(w.fuzz[t] * (2 * k + 1)) - k;
}
const band = (mid, k) => ({ mid, lo: mid - k, hi: mid + k });

function newTide(seed) {
  const w = tideWorld(seed);
  return { w, elev: w.elev.slice(), shells: w.shells.slice(), pos: 0, carry: 0, bank: 0, turn: 0, swept: 0, rand: rng(seed * 31 + 3) };
}

// One action: l (towards the hut), r (seawards), g (gather), w (wait).
function tideAct(g, cmd) {
  const now = g.w.tides[g.turn];
  let steps = 1;
  if (cmd === 'l' || cmd === 'r') {
    const to = g.pos + (cmd === 'l' ? -1 : 1);
    if (to < 0 || to >= TIDE.WIDTH || g.elev[to] < now) return false;
    if (g.carry >= TIDE.HEAVY) steps = 2;
    g.pos = to;
    if (g.pos === 0) {
      g.bank += g.carry;
      g.carry = 0;
    }
  } else if (cmd === 'g') {
    if (g.pos === 0 || g.shells[g.pos] === 0 || g.carry >= TIDE.CAPACITY) return false;
    const take = Math.min(2, g.shells[g.pos], TIDE.CAPACITY - g.carry);
    g.shells[g.pos] -= take;
    g.carry += take;
  } else if (cmd !== 'w') return false;
  for (let s = 0; s < steps && g.turn < TIDE.TURNS; s++) {
    g.turn++;
    if (g.turn >= TIDE.TURNS) break;
    const level = g.w.tides[g.turn];
    for (let i = 1; i < TIDE.WIDTH; i++) if (g.elev[i] < level && g.rand() < 0.5) g.shells[i] = Math.min(9, g.shells[i] + 1);
    if (g.elev[g.pos] < level) {
      g.carry = 0;
      g.pos = 0;
      g.swept++;
    }
  }
  return true;
}

// What the player knows at turn `now` about turn t: { lo, mid, hi } or null.
function told(g, cond, t) {
  const f = TIDE_FORECASTS[cond];
  if (t === g.turn) return band(g.w.tides[t], 0); // the tide now is seen
  if (t - g.turn > f.reach) return null;
  return f.say(g.w, t, t - g.turn);
}

// A searching player. `lean` picks which part of the band it plans on
// (1: the top, the cautious edge; 0: the middle). For turns with no forecast it
// assumes `unknown`. `learn` makes it watch, turn by turn, how the forecast of
// a tide compared with the tide that came, and shift later forecasts by the
// average error seen so far (it cannot see bias before it has seen tides).
function tidePlanner({ lean = 1, unknown = 9, depth = 5, oracle = false, learn = false } = {}) {
  return (g, cond, memory) => {
    let shift = 0;
    if (learn && memory.errors.length >= 3) shift = -Math.round(memory.errors.reduce((a, b) => a + b, 0) / memory.errors.length);
    const tideAt = (t) => {
      if (oracle) return g.w.tides[Math.min(t, g.w.tides.length - 1)];
      const k = told(g, cond, t);
      if (!k) return unknown;
      return k.mid + shift + lean * (k.hi - k.mid);
    };
    const sim = (s, a) => {
      const now = tideAt(s.turn);
      let steps = 1;
      if (a === 'l' || a === 'r') {
        const to = s.pos + (a === 'l' ? -1 : 1);
        if (to < 0 || to >= TIDE.WIDTH || g.elev[to] < now) return null;
        if (s.carry >= TIDE.HEAVY) steps = 2;
        s.pos = to;
        if (s.pos === 0) {
          s.bank += s.carry;
          s.carry = 0;
        }
      } else if (a === 'g') {
        if (s.pos === 0 || s.shells[s.pos] === 0 || s.carry >= TIDE.CAPACITY) return null;
        const take = Math.min(2, s.shells[s.pos], TIDE.CAPACITY - s.carry);
        s.shells = s.shells.slice();
        s.shells[s.pos] -= take;
        s.carry += take;
      }
      for (let k = 0; k < steps && s.turn < TIDE.TURNS; k++) {
        s.turn++;
        if (s.turn < TIDE.TURNS && g.elev[s.pos] < tideAt(s.turn)) {
          s.carry = 0;
          s.pos = 0;
          s.swept++;
        }
      }
      return s;
    };
    const value = (s) => {
      const left = TIDE.TURNS - s.turn;
      const walk = s.pos * (s.carry >= TIDE.HEAVY ? 2 : 1);
      const carried = walk <= left ? s.carry * (g.elev[s.pos] < unknown ? 0.55 : 0.95) * (1 - walk / 40) : 0;
      let lure = 0;
      for (let i = 1; i < TIDE.WIDTH; i++) if (s.shells[i] > 0 && i * 2 + Math.abs(i - s.pos) < left) lure = Math.max(lure, s.shells[i] / (3 + Math.abs(i - s.pos)));
      return s.bank + carried + 0.3 * lure - 4 * s.swept;
    };
    const search = (s, d) => {
      if (d === 0 || s.turn >= TIDE.TURNS) return value(s);
      let best = -Infinity;
      for (const a of 'lrgw') {
        const n = sim({ ...s }, a);
        if (n) best = Math.max(best, search(n, d - 1));
      }
      return best === -Infinity ? value(s) : best;
    };
    let bestA = 'w';
    let bestV = -Infinity;
    for (const a of 'lrgw') {
      const n = sim({ pos: g.pos, carry: g.carry, bank: g.bank, turn: g.turn, shells: g.shells, swept: 0 }, a);
      if (n) {
        const v = search(n, depth - 1);
        if (v > bestV) {
          bestV = v;
          bestA = a;
        }
      }
    }
    return bestA;
  };
}

const TIDE_PLAYERS = {
  trusting: tidePlanner({ lean: 0 }), // plans on what the forecast says
  cautious: tidePlanner({ lean: 1 }), // plans on the top of the stated band
  learning: tidePlanner({ lean: 1, learn: true }), // the cautious player, correcting for bias it has seen
};

// The bank, and (with full = true) how often the sea took the bag.
function playTide(seed, cond, player, full = false) {
  const g = newTide(seed);
  const memory = { errors: [], said: {} };
  while (g.turn < TIDE.TURNS) {
    // remember what was forecast for each coming turn, to learn from later
    const f = TIDE_FORECASTS[cond];
    for (let k = 1; k <= f.reach && g.turn + k < TIDE.TURNS; k++) if (!(g.turn + k in memory.said)) memory.said[g.turn + k] = f.say(g.w, g.turn + k, k);
    const before = g.turn;
    if (!tideAct(g, player(g, cond, memory))) tideAct(g, 'w');
    for (let t = before + 1; t <= g.turn && t < TIDE.TURNS; t++) if (memory.said[t]) memory.errors.push(memory.said[t].mid - g.w.tides[t]);
  }
  return full ? { bank: g.bank, swept: g.swept } : g.bank;
}

// The ceiling: a player that sees every true tide.
const tideOracle = tidePlanner({ oracle: true, depth: 6 });

module.exports = {
  rng,
  gauss,
  PICNIC,
  PICNIC_FORECASTS,
  PICNIC_PLAYERS,
  picnicWorld,
  playPicnic,
  recalibration,
  BASE_RATE,
  TIDE,
  TIDE_FORECASTS,
  TIDE_PLAYERS,
  tideWorld,
  newTide,
  tideAct,
  told,
  tidePlanner,
  playTide,
  tideOracle,
};
