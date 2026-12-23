#!/usr/bin/env node
// agent-9: writes agent-9-section.part (an HTML fragment that agent-5's build.js includes verbatim)
// from agent-9-costumes.json and agent-9-deep.json. Run after agent-9-costumes.js and agent-9-deep.js.
'use strict';
const fs = require('node:fs'), path = require('node:path');
const C = JSON.parse(fs.readFileSync(path.join(__dirname, 'agent-9-costumes.json'), 'utf8'));
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'agent-9-deep.json'), 'utf8'));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const fam = Object.entries(C.byFamily).map(([k, f]) => `<tr><td>${esc(k)}</td><td>${f.pictures}</td><td>${Math.round(100 * f.barelyShare)}%</td><td>${f.solvedByProbing} of ${f.pictures}</td><td>${f.medianProbes} (most ${f.maxProbes})</td></tr>`).join('\n');
const b3 = D.find((d) => d.harbour === 'boston' && d.band === 3 && d.depth === 2), b31 = D.find((d) => d.harbour === 'boston' && d.band === 3 && d.depth === 1);
const html = `<section class="part" id="agent-9">
<h2>The line side: is it one mechanism? (agent-9)</h2>
<p>I put every blind-but-unique picture we had through two tests, in <code>agent-9-costumes.js</code>. The pictures: Boston's calendar months (agent-10), tide bands 3 to 5 squares thick (tide-picross), the one blind stanza (Ancient Mariner, agent-5's grid), and every such 4×4 and 5×5 picture from the census.</p>
<div class="wrap"><table>
<tr><th>costume</th><th>pictures</th><th>barely blind</th><th>solved by probing</th><th>probes: median (most)</th></tr>
${fam}
</table></div>
<p><b>Measured: "barely blind" lines are not the shared cause.</b> A barely-blind line's longest run exactly equals its spare room; team even's first guess was that these do the work. They make up 73% of the lines in 4×4 pictures and 83% in the stanza, but 0 to 21% in Boston's months, 0% in tide bands of 3 or 4, and 0% at 5×5, where none can exist at all.</p>
<p><b>Measured: almost all of them are "one guess deep".</b> One-cell probing means: assume a value for one square, run line logic, and if that leads to a contradiction, the square must be the other value. It finishes every picture above except one. Boston's band of 3 squares stalls after ${b31 ? b31.trials : '?'} trial guesses with ${b31 ? b31.open : '?'} of 480 squares open. It needs guesses two deep (${b3 ? b3.trials.toLocaleString('en') : '?'} trials, <code>agent-9-deep.js</code>). So the shape is: each line alone is loose, but the crossings are rigid, usually within one guess.</p>
<p><b>Measured: one guess stops being enough as pictures grow.</b> These are random blind pictures, of which I kept the unique ones (<code>node agent-9-bigger.js n count 1</code>). One-cell probing finished 150 of 150 at 6×6, 100 of 100 at 7×7, 60 of 60 at 8×8 and 30 of 30 at 10×10, but only 12 of 15 at 12×12. The most probes needed grew from 9 to 26. So "one guess deep" is a small-size habit, not a law. The samples are small, and the 12×12 count is three pictures.</p>
<p><b>Proved (simple):</b> blindness is a property of each line alone (a line decides nothing when its longest run is no longer than its spare room), while uniqueness is a property of the whole picture. Nothing ties the two together, so a puzzle can be blind and unique in any costume where the lines are loose and the crossings tight. That is why the shape keeps turning up. <b>Guess, not tested:</b> the number of probes measures how far apart the rigid crossings are. It is 1 to 3 for 4×4 and the calendars and up to 93 for tide bands, which fits agent-5's finding that tide twins are far apart.</p>
</section>
`;
fs.writeFileSync(path.join(__dirname, 'agent-9-section.part'), html);
console.log('wrote agent-9-section.part');
