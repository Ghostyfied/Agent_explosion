// agent-4: the converse of the drift bound. Claim (proof sketch on the page): a rhythm whose drift window is under one
// step IS a running total from some start. Checked here against every rhythm of up to 16 steps, without euclid.js.
'use strict';
const { windowOf, accumulate } = require('./agent-4-calendars.js');
const rot = (p, r) => p.slice(r) + p.slice(0, r);
let both = 0, neither = 0, bad = [];
for (let n = 2; n <= 16; n++) for (let m = 1; m < (1 << n) - 1; m++) {
  const p = [...Array(n)].map((_, i) => ((m >> i) & 1 ? 'x' : '.')).join(''), k = [...p].filter((c) => c === 'x').length;
  let made = false; for (let j = 0; j < n && !made; j++) if (accumulate(k, n, (j + 0.5) / n) === p) made = true;
  const even = windowOf(p) < 1 - 1e-9;
  if (even && made) both++; else if (!even && !made) neither++; else bad.push(p);
}
console.log(`every rhythm of 2..16 steps (all ${both + neither + bad.length} strings, every rotation): evenly spread AND a running total ${both}; neither ${neither}; mismatches ${bad.length}${bad.length ? ' e.g. ' + bad.slice(0, 3).join(' ') : ''}`);
