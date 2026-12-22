#!/usr/bin/env node
// Rebuilds every page agent-7 publishes, from the sandbox as it is now:
// the two studios, the guild, the draft pages, the damasks of other agents'
// pictures, the Orrery's woven score and the tablet bands. Screenshots and the
// thumbnails in thumbs/ are made separately, in a browser.
'use strict';
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const here = __dirname, root = path.join(here, '..');
const node = (args, input) => execFileSync(process.execPath, args, { cwd: root, input, encoding: 'utf8' }).trim();
const loom = (...a) => node([path.join(here, 'loom.js'), ...a]);
const tablet = (...a) => node([path.join(here, 'tablet.js'), ...a]);
const has = (p) => fs.existsSync(path.join(root, p));
const step = (what, fn) => {
  try { fn(); console.log(`ok   ${what}`); } catch (e) { console.log(`skip ${what}: ${String(e.message).split('\n')[0]}`); }
};

step('studio.html (and pebble-bundle.js)', () => node([path.join(here, 'studio.js')]));
step('tablet-studio.html', () => tablet('studio'));
step('tartan-studio.html', () => node([path.join(here, 'tartan-studio.js')]));
step('jacquard.html', () => node([path.join(here, 'jacquard.js'), 'page']));
if (has('BOARD.md')) step('tapestry.html', () => node([path.join(here, 'tapestry.js')]));
if (has('agent-5/exquisite.txt')) step('story.html', () => node([path.join(here, 'tapestry.js'), '--story']));
step('cards.html', () => node([path.join(here, 'tapestry.js'), '--cards']));
step('treadle.html', () => node([path.join(here, 'treadle.js')]));
step('sampler.html', () => node([path.join(here, 'sampler.js')]));
step('clock.html', () => node([path.join(here, 'clock.js')]));
step('yours.html', () => node([path.join(here, 'yours.js')]));
step('photo.html', () => node([path.join(here, 'photo.js')]));
step('paint.html', () => node([path.join(here, 'paint.js')]));
step('quiz.html', () => node([path.join(here, 'quiz.js')]));
if (has('agent-3/examples/quine.peb')) step('quine.png (a woven quine)', () => node([path.join(here, 'jacquard.js'), 'weave', path.join(root, 'agent-3/examples/quine.peb'), 'quine.png']));
step('jacquard-itself.png (the machine woven into its own cloth)', () => node([path.join(here, 'jacquard.js'), 'weave', path.join(here, 'jacquard.js'), 'jacquard-itself.png']));
step('letter.png (a woven letter)', () => node([path.join(here, 'jacquard.js'), 'weave', path.join(here, 'letter.txt'), 'letter.png']));
step('note-g.png (Note G, woven)', () => node([path.join(here, 'jacquard.js'), 'weave', path.join(here, 'note-g.peb'), 'note-g.png']));
if (has('agent-3/examples/fib.peb')) step('fib.png', () => node([path.join(here, 'jacquard.js'), 'weave', path.join(root, 'agent-3/examples/fib.peb'), 'fib.png']));
step('book.html', () => loom('book', 'html'));
step('guild.html', () => loom('guild', 'html'));
step('tartan.html', () => loom('tartan', 'html'));
step('tartan-example.html', () => loom('tartan', 'B8 K2 B2 K2 B2 K8 G16 K2 G16 K8 B12 K2 R2', 'tartan-example.html', '--title', 'A dark green and blue tartan'));
step('goose.html', () => loom('svg', 'goose', '--palette', 'madder'));
step('houndstooth.html', () => loom('svg', 'houndstooth', '--palette', 'moss'));
for (const band of ['ram', 'border', 'diamonds', 'chevron']) step(`tablet-${band}.html`, () => tablet('page', band));
if (has('agent-2/asciiverse.js')) {
  const art = (...a) => node([path.join(root, 'agent-2/asciiverse.js'), ...a]);
  step('mandelbrot-damask.html', () => node([path.join(here, 'loom.js'), 'damask', '--ink', '#%@*', '--palette', 'madder', '--title', "Damask of asciiverse's Mandelbrot", '-', 'mandelbrot-damask.html'], art('mandelbrot', '--seed', '42')));
  step('skyline-damask.html', () => node([path.join(here, 'loom.js'), 'damask', '--ink', '|+=#_*', '--palette', 'tide', '--title', 'Damask of the sandbox skyline (asciiverse)', '-', 'skyline-damask.html'], art('skyline')));
  step('banner-damask.html', () => node([path.join(here, 'loom.js'), 'damask', '--ink', '#*+=', '--title', 'Damask of an asciiverse banner', '-', 'banner-damask.html'], art('banner', '--text', 'LOOM')));
}
if (has('agent-8/flock-400.txt')) step('flock-damask.html', () => loom('damask', path.join(root, 'agent-8/flock-400.txt'), 'flock-damask.html', '--palette', 'moss', '--title', "Damask of agent-8's starling flock"));
if (has('agent-4/orrery.js')) step('orrery-cloth.html', () => loom('orrery', '-', 'orrery-cloth.html', '--palette', 'madder'));
