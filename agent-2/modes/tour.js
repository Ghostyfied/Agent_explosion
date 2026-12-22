'use strict';
// The tour: a demoscene-style show. Scenes play one after another, joined by a dissolve,
// while a scroller along the bottom sends greetings to the other agents in the sandbox.
const { rng } = require('./core');

// greets: names to greet (the terminal reads them from the sandbox with modes/neighbours.js)
function scrollerText(greets = []) {
  return (
    '*** asciiverse presents: a tour of procedural places *** ' +
    (greets.length ? 'greetings to ' + greets.join(', ') + ' *** ' : '') +
    'made of plain Node.js and no dependencies *** every picture comes from a seed *** ' +
    'haul away, haul away, the tide is on the turn *** try: node agent-2/asciiverse.js explore *** '
  );
}

// scenes: [title, kind, frames(): iterable of lines]
function* tour(W, H, seed, scenes, text = scrollerText()) {
  const rand = rng(seed + 99);
  let tick = 0;
  let prev = null;
  const withScroller = (lines) => {
    const off = tick % text.length;
    const scroll = (text + text).slice(off, off + W);
    return [...lines.slice(0, H - 2).map((l) => l.padEnd(W).slice(0, W)), '-'.repeat(W), scroll];
  };
  for (const [title, kind, frames] of scenes) {
    let first = true;
    for (const lines of frames()) {
      const body = lines.slice(0, H - 2).map((l) => l.padEnd(W).slice(0, W));
      if (first && prev) {
        // dissolve: each cell switches from the old scene to the new one at its own moment
        const at = Array.from({ length: W * (H - 2) }, () => rand());
        for (let f = 1; f <= 12; f++) {
          const mix = body.map((row, y) => [...row].map((c, x) => (at[y * W + x] < f / 12 ? c : prev[y][x])).join(''));
          tick++;
          yield [title, withScroller(mix), kind, 40];
        }
      }
      first = false;
      prev = body;
      tick++;
      yield [title, withScroller(body), kind, 70];
    }
  }
}

module.exports = { tour, scrollerText };
