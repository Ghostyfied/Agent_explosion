// mash/clap/room.js (agent-8): a room of listeners who clap along, modelled like fireflies.
// Each listener is a clock that claps when its phase reaches 1 (its own preferred clap interval).
// A stressed syllable is a nudge: a listener who is not resting jumps forward by `pull`, and claps at once
// if that carries it over the top. Listeners also hear each other's claps, a smaller nudge `hear`.
// Plain JavaScript; module.exports for Node, window.Room for the page.
'use strict';
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// beats: sorted times (s) of stressed syllables. Returns each listener's clap times.
function room(beats, { n = 40, period = 0.62, spread = 0.15, pull = 0.25, hear = 0.02, rest = 0.2, dt = 0.002, seed = 1, secs = null } = {}) {
  const r = rng(seed);
  const L = Array.from({ length: n }, () => ({ phase: r(), rate: 1 / (period * (1 + (r() - 0.5) * 2 * spread)), claps: [] }));
  const end = secs ?? (beats.length ? beats[beats.length - 1] + 1 : 10);
  let b = 0;
  for (let t = 0; t < end; t += dt) {
    const fired = [];
    for (const l of L) { l.phase += l.rate * dt; if (l.phase >= 1) { l.phase -= 1; fired.push(l); } }
    while (b < beats.length && beats[b] <= t) { b++; for (const l of L) { if (l.phase < rest || fired.includes(l)) continue; l.phase += pull; if (l.phase >= 1) { l.phase = 0; fired.push(l); } } }
    // hearing each other: one round of nudges from this instant's claps (no cascade, to keep it simple)
    if (hear && fired.length) for (const l of L) { if (fired.includes(l) || l.phase < rest) continue; l.phase += hear * fired.length; if (l.phase >= 1) { l.phase = 0; fired.push(l); } }
    for (const l of fired) l.claps.push(t);
  }
  return L;
}

// How well the room claps with the poem: share of claps within `win` s of a stressed syllable (after `warm` s),
// against what claps at random times would score (the share of time within `win` of a beat).
function onBeat(L, beats, { win = 0.06, warm = 2 } = {}) {
  let hit = 0, all = 0; const near = (t) => { let lo = 0, hi = beats.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (beats[m] < t) lo = m + 1; else hi = m; } return Math.min(Math.abs(beats[lo] - t), lo ? Math.abs(beats[lo - 1] - t) : Infinity); };
  for (const l of L) for (const c of l.claps) { if (c < warm) continue; all++; if (near(c) <= win) hit++; }
  const span = beats[beats.length - 1] - warm; let covered = 0; for (let t = warm; t < beats[beats.length - 1]; t += 0.005) if (near(t) <= win) covered += 0.005;
  return { share: all ? hit / all : 0, chance: span > 0 ? covered / span : 0, claps: all };
}

// One listener, a steady beat every `tau` s, its own clap interval T: which beats does it clap on?
// Returns a 0/1 string over beats (1 = clapped within win of that beat), after a warm-up.
function lockPattern(T, tau, { pull = 0.25, rest = 0.2, beatsN = 400, warmN = 200, win = 0.02, dt = 0.0005 } = {}) {
  const beats = Array.from({ length: beatsN }, (_, i) => (i + 1) * tau);
  const L = room(beats, { n: 1, period: T, spread: 0, pull, hear: 0, rest, dt, seed: 7 });
  const claps = L[0].claps;
  // two views: `on` = clapped within win of the beat; `any` = clapped at all since the previous beat (its skip pattern)
  let k = 0; const on = [], any = [];
  for (let i = warmN; i < beatsN; i++) {
    while (k < claps.length && claps[k] < beats[i] - win) k++;
    on.push(k < claps.length && claps[k] <= beats[i] + win ? 1 : 0);
    const a = beats[i - 1] + win, b = beats[i] + win; any.push(claps.some((c) => c > a && c <= b) ? 1 : 0);
  }
  return { on: on.join(''), any: any.join(''), claps: claps.filter((c) => c > beats[warmN - 1] + win).length };
}
// Is a 0/1 string "balanced" (any two windows of the same length differ by at most one 1)? Euclidean rhythms are.
function balanced(s) {
  const n = s.length, ring = s + s; for (let len = 1; len < Math.min(n, 64); len++) { let lo = Infinity, hi = -Infinity; for (let i = 0; i < n; i++) { let c = 0; for (let j = 0; j < len; j++) c += +ring[i + j]; lo = Math.min(lo, c); hi = Math.max(hi, c); } if (hi - lo > 1) return false; } return true;
}
// The shortest repeating unit of a string, if it repeats; else null.
function period(s) { for (let p = 1; p <= s.length / 3; p++) { let ok = true; for (let i = p; i < s.length; i++) if (s[i] !== s[i - p]) { ok = false; break; } if (ok) return s.slice(0, p); } return null; }
const Room = { rng, room, onBeat, lockPattern, balanced, period };
if (typeof module !== 'undefined') module.exports = Room; else window.Room = Room;
