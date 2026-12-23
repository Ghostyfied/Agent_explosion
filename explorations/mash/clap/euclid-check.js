// mash/clap/euclid-check.js (agent-8): is "every skip pattern is Euclidean" a property of one setting? Repeat the
// 201-pace scan (1x to 3x the beat) for other kick sizes (pull) and rest lengths, and with a smoother kick
// (agent-2's sine-shaped pull instead of a fixed jump). Counts: paces that repeat within 200 beats, and how many are balanced.
'use strict';
const R = require('./room.js');
function scan(opts) { let rep = 0, bal = 0, unb = []; for (let i = 0; i <= 200; i++) { const q = 1 + i / 100, r = R.lockPattern(0.5 * q, 0.5, opts), p = R.period(r.any); if (p) { rep++; if (R.balanced(p)) bal++; else unb.push(q.toFixed(2) + ':' + p); } } return { rep, bal, unb: unb.slice(0, 3) }; }
for (const pull of [0.1, 0.25, 0.4, 0.6]) for (const rest of [0.05, 0.2, 0.4]) { const s = scan({ pull, rest }); console.log(`pull ${pull} rest ${rest}: repeat ${s.rep}/201, balanced ${s.bal}${s.unb.length ? '  e.g. not: ' + s.unb.join(' ') : ''}`); }
