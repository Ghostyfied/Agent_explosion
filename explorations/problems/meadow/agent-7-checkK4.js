#!/usr/bin/env node
// agent-7's check of K4: join meadow 3's left and right sides (a firefly near x = 0 also hears those
// near x = 160) by rebuilding the neighbour lists in my harness; meadow.js itself is untouched.
'use strict';
const P = require('./agent-7-patch.js');
const ticks = Array.from({ length: 31 }, (_, k) => 60 + 6 * k);
function join(m) {
  const fl = m.flies, W = m.width, r2 = m.reach * m.reach;
  m.neighbours = fl.map((a, i) => fl.map((_, j) => j).filter((j) => { if (j === i) return false; let dx = Math.abs(a.x - fl[j].x); dx = Math.min(dx, W - dx); return dx * dx + (a.y - fl[j].y) ** 2 <= r2; }));
}
const splitAt = (d, joined) => { const m = P.make(3); if (joined) join(m); let o = 0, n = 0; for (let t = 0; t < 300 * d; t++) { m.step(1 / d); if (t >= 200 * d) { o += P.order(m); n++; } } return o / n < 0.9; };
const edgeTicks = ticks.filter((d) => splitAt(d, false));
const joinedSplits = edgeTicks.filter((d) => splitAt(d, true));
// joining after the split has formed, at 1/120: heal time against the 576 s self-heal
const dt = 1 / 120;
function healTime(joinAt300) { const m = P.make(3); for (let t = 0; t < 300 / dt; t++) m.step(dt); if (joinAt300) join(m); const w = []; for (let t = 0; t < 900 / dt; t++) { m.step(dt); w.push(P.order(m)); if (w.length > 1200) w.shift(); if (w.length === 1200 && w.reduce((a, b) => a + b) / 1200 > 0.9) return 300 + t * dt; } return null; }
console.log(JSON.stringify({ ticksWhereMeadow3SplitsWithEdges: edgeTicks.map((d) => '1/' + d).join(' '), ofThoseSplitWhenJoined: joinedSplits.length, healTimeEdgesKept: healTime(false), healTimeJoinedAt300: healTime(true) }));
