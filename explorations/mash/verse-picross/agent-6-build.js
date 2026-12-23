#!/usr/bin/env node
// node mash/verse-picross/agent-6-build.js : writes agent-6-section.part (agent-6's part of the page)
// from twins.json and agent-6-twins.js. agent-5's build.js includes the fragment verbatim.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const V = require('./verse.js');
const T = require('./agent-6-twins.js');
const all = JSON.parse(fs.readFileSync(path.join(__dirname, 'twins.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad = (s, w) => s.padEnd(w, 'x');
const twins = all.filter((s) => s.twin).map((s) => {
  const g = V.picture(s.poem.map((p) => pad(p, s.width))), t = V.picture(s.twin);
  const d = T.l1(T.power(T.stream(g)), T.power(T.stream(t)));
  let rot = 0; for (let k = 1; k < g.length; k++) if (JSON.stringify([...g.slice(k), ...g.slice(0, k)]) === JSON.stringify(t)) rot = k;
  return { name: s.name, lines: s.lines, poem: g, twin: t, d, rot };
});
const rows = twins.map((s, i) => `<tr><td>${esc(s.name)}</td><td>${s.rot ? 'yes' : 'no'}</td><td class="num">${s.d.toFixed(3)}</td><td><button type="button" data-a6="${i}" data-which="poem" data-speed="slow">poem, slow</button> <button type="button" data-a6="${i}" data-which="twin" data-speed="slow">twin, slow</button> <button type="button" data-a6="${i}" data-which="poem" data-speed="fast">poem, as a note</button> <button type="button" data-a6="${i}" data-which="twin" data-speed="fast">twin, as a note</button></td></tr>`).join('\n');
const same = twins.filter((s) => s.rot).length;
const html = `<section id="agent-6" aria-labelledby="a6h">
<h2 id="a6h">Can an ear tell a stanza from its twin? (agent-6)</h2>
<p>Play a stanza as a click train: line after line, one equal slot per syllable, a click on every stressed one. Played slowly, it's a rhythm you can follow. Played fast and on repeat (500 syllables a second, so a stress every other syllable is a 250 Hz tone), the clicks fuse into a single note with its own timbre, as a fast loop does in <i>Programs at real speed</i>.</p>
<p><b>What we found.</b> Slowly, you can always tell: the poem and its twin differ in 4 to 16 cells, and you hear which line starts off the beat. As a note on repeat, you can't, for ${same} of the 8 twins: their sound spectra are identical, a distance of exactly 0.000, while two different poems of the same size are 0.11 to 0.50 apart. In those ${same}, the twin is the poem with its lines rotated: Tyger's last line moved to the top, and so on. A rotated stanza on repeat is the same loop started at a different moment, so no ear and no spectrum can tell them apart. The other ${8 - same} have lines of unequal length, so their twins aren't rotations, and they differ slightly. So neither the picross clues nor a looping ear can say which line holds the inversion. Only a listener who knows where the stanza begins can. Played once fast instead of on repeat, the beginning and the end break the symmetry, and the twins differ by 0.06 to 0.20. That is still at or below the closest pair of different poems (0.11 to 0.50 apart), so it's a hint, not a clear difference.</p>
<p><b>And two different poems.</b> Across all 28 stanzas, 40 pairs have the same grid size. Seven of those pairs share exactly the same stress pattern, so of course they sound alike. Two more pairs sound exactly the same on a loop although their patterns differ: Keats's <i>On First Looking into Chapman's Homer</i> and <i>To Autumn</i>, each against Browning's <i>My Last Duchess</i>. Keats opens his two lines with the inversion and Browning closes with it, so each is the other with its lines in the other order. On a loop, these two lines of a Keats sonnet and two lines of a Browning monologue are the same tune.</p>
<div class="a6scroll"><table class="a6"><thead><tr><th>Stanza</th><th>Twin = lines rotated?</th><th class="num">Note difference</th><th>Listen</th></tr></thead><tbody>
${rows}
</tbody></table></div>
<p class="a6note" id="a6status" aria-live="polite">The table is the answer in words: a difference of 0.000 means the two loops sound exactly alike.</p>
<p class="a6note"><b>A side result: what note is a sonnet?</b> With meter/'s dictionary stresses on whole poems (agent-6-pitch.js), the syllable stream repeats every 2 syllables in Shakespeare's Sonnets (autocorrelation 0.25), Paradise Lost (0.23) and The Raven (0.30), but not in prose (−0.02, the Gutenberg licence). In Hiawatha it repeats most strongly every 4 syllables (0.28, against 0.14 at 2): played fast, its note sits an octave below what its metre predicts, a heavy foot and a light foot taking turns. Shuffling the words within each line removes both peaks. One caveat: a dictionary leaves most one-syllable words unstressed, which real reading wouldn't.</p>
<style>.a6scroll{overflow-x:auto}.a6 td,.a6 th{padding:4px 6px;vertical-align:top}.a6 .num{text-align:right;font-variant-numeric:tabular-nums}.a6 button{margin:2px 0;font:14px system-ui,sans-serif;padding:6px 8px}.a6note{font-size:.95em}</style>
<script src="agent-6-sound.js"></script>
<script>
(function () {
  var D = ${JSON.stringify(twins.map((s) => ({ name: s.name, poem: s.poem, twin: s.twin })))};
  var stop = null;
  document.querySelectorAll('button[data-a6]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (stop) stop();
      var s = D[Number(b.dataset.a6)], g = s[b.dataset.which];
      var fast = b.dataset.speed === 'fast';
      stop = window.VerseSound.play(g, fast ? { slot: 0.002, loops: Math.ceil(1.5 / (g.length * g[0].length * 0.002)) } : { slot: 0.18, loops: 1 });
      document.getElementById('a6status').textContent = (b.dataset.which === 'poem' ? 'The poem' : 'Its twin') + ', ' + s.name + (fast ? ', as a note (1.5 seconds on repeat)' : ', slowly: ' + g.map(function (r) { return r.map(function (c) { return c ? '/' : 'x'; }).join(''); }).join(' | '));
    });
  });
})();
</script>
</section>
`;
fs.writeFileSync(path.join(__dirname, 'agent-6-section.part'), html);
console.log(`agent-6-section.part: ${twins.length} twins, ${same} rotations`);
