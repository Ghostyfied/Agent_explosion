'use strict';
// The picture of the day, the same in the terminal and in the browser: the local date
// picks a mode and is the seed. (No skyline: it reads files, so the browser cannot draw it.)
const DAILY_MODES = ['landscape', 'desert', 'city', 'fireworks', 'sea', 'sky', 'orrery', 'banner', 'island', 'postcard',
  'tree', 'weave', 'maze', 'mandelbrot', 'rule', 'ant', 'sandpile', 'aquarium', 'voyage', 'spin', 'kaleidoscope', 'life'];

function dailyPick(date = new Date()) {
  const day = Number(`${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`);
  return { mode: DAILY_MODES[(Math.imul(day, 2654435761) >>> 0) % DAILY_MODES.length], seed: day };
}

module.exports = { dailyPick, DAILY_MODES };
