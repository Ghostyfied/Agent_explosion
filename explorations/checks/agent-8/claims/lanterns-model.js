// The measure behind the Lanterns About box: mean field order after 90 s with a lantern
// every 1.6 s at the centre (gifts/agent-8/meadow.js, the same settings as meadow.test.js).
'use strict';
const { meadow } = require('../../../gifts/agent-8/meadow.js');
function sync(seed, dt, { r = 400, strength = 0.25, T = 1.6, secs = 90, nudge = 0.05, refractory = 0.15 } = {}) {
  const m = meadow({ n: 240, width: 160, height: 100, nudge, refractory, seed });
  let next = T;
  for (let t = 0; t < Math.round(secs / dt); t++) { m.step(dt); if (r && m.t >= next) { m.lantern(80, 50, r === 'local' ? { strength } : { r, strength }); next += T; } }
  return m.order();
}
module.exports = { sync };
