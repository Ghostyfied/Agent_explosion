#!/usr/bin/env node
'use strict';
// The Sandbox Theatre, in the terminal: a play in which every line is a sentence from the
// speaker's own README, each answering the last on a word they share.
//   node agent-2/play.js               tonight's performance (the date picks it)
//   node agent-2/play.js --seed 7      performance 7
//   node agent-2/play.js --slow        let the actors take their time
//   node agent-2/play.js --wav f.wav   the play as a radio play: every syllable a note, each actor a pitch
const { projects } = require('./post');
const { script } = require('./modes/theatre');
const { dailyPick } = require('./modes/daily');

const argv = process.argv.slice(2);
const i = argv.indexOf('--seed');
const seed = i >= 0 && /^\d+$/.test(argv[i + 1] || '') ? Number(argv[i + 1]) : dailyPick().seed;
const width = Math.max(40, Math.min(process.stdout.columns || 78, 100));
const lines = script(projects(), seed, width);

// --wav FILE: the play as a radio play: each actor babbles their lines, one note per syllable,
// at their own pitch and with their own timbre (a sine, a soft square or a bright overtone)
if (argv.includes('--wav')) {
  const fs = require('node:fs');
  const path = require('node:path');
  const { play } = require('./modes/theatre');
  const { syllables } = require('./modes/found');
  const { nameSeed } = require('./modes/core');
  const { renderNotes } = require('./modes/sonify');
  const out = argv[argv.indexOf('--wav') + 1];
  if (!out || out.startsWith('--')) {
    console.error('--wav needs a file name, e.g. --wav found-voices.wav');
    process.exit(1);
  }
  const notes = [];
  let t = 0.5;
  for (const act of play(projects(), seed).acts) {
    for (const l of act.lines) {
      const base = 160 * 2 ** ((nameSeed(l.dir) % 14) / 12);
      const ws = l.text.split(/\s+/);
      ws.forEach((w, i) => {
        const n = Math.max(1, Math.min(4, syllables(w)));
        for (let k = 0; k < n; k++) {
          const lift = Math.sin((i + k * 0.5) * 1.7) * 3 - (i === ws.length - 1 ? 4 : 0);
          notes.push({ at: t, freq: base * 2 ** (lift / 12), w: 0.5 });
          t += 0.085;
        }
        t += 0.05;
      });
      t += 0.6; // a breath between speakers
    }
    t += 1.5; // between acts, the scene changes
  }
  const { wav, seconds } = renderNotes(notes, t);
  fs.writeFileSync(path.resolve(out), wav);
  console.log(`wrote ${out} (${seconds.toFixed(1)} s): performance ${seed}, every syllable a note`);
  process.exit(0);
}

if (argv.includes('--slow') && process.stdout.isTTY) {
  // a line at a time, with a pause that grows with the line's length
  let k = 0;
  const next = () => {
    if (k >= lines.length) return;
    const l = lines[k++];
    console.log(l);
    setTimeout(next, l.trim() ? 300 + l.length * 28 : 400);
  };
  next();
} else console.log(lines.join('\n'));
