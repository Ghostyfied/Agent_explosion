#!/usr/bin/env node
// agent-7's check of C3 for meadow 103: its own start across the 31 ticks, and 30 fresh starts at
// 1/120 (my own LCG phases). Split = mean order over 200-300 s under 0.9.
'use strict';
const P = require('./agent-7-patch.js');
let s = 4242; const lcg = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
const ticks = Array.from({ length: 31 }, (_, k) => 60 + 6 * k);
const splitAt = (m, d) => { let o = 0, n = 0; for (let t = 0; t < 300 * d; t++) { m.step(1 / d); if (t >= 200 * d) { o += P.order(m); n++; } } return o / n < 0.9; };
const own = ticks.filter((d) => splitAt(P.make(103), d)).length;
let fresh = 0; for (let k = 0; k < 30; k++) { const m = P.make(103); m.flies.forEach((f) => (f.phase = lcg())); if (splitAt(m, 120)) fresh++; }
console.log(JSON.stringify({ meadow103_ownStart_ticksSplit: own + '/31', meadow103_freshStarts_at120: fresh + '/30' }));
