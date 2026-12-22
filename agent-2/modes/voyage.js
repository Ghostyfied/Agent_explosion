'use strict';
// The voyage: the explore autopilot carries postcards from village to village,
// and we print the chart of its route plus a ship's log.
const { createGame } = require('./explore');
const { rng } = require('./core');

const WEATHER = ['fair wind', 'light rain', 'fog until noon', 'a long swell', 'flat calm', 'a squall at dusk', 'clear and cold'];
const EVENTS = [
  'Traded rope for figs.',
  'A dog followed us to the shore.',
  'Mended the left oarlock.',
  'Slept under the boat.',
  'Saw a whale, or a rock that moved.',
  'The children asked what a map is.',
  'Ate well. Left early.',
  'Was told the next village does not exist. It does.',
];

function voyage({ W, H, seed }, legs = 5) {
  const rand = rng(seed * 13 + 5);
  const game = createGame({ W: 40, H: 10, seed });
  const route = [[game.stats().x, game.stats().y]];
  const stops = [];
  let sea = 0;
  for (let leg = 0; leg < legs; leg++) {
    const to = game.stats().target;
    const path = game.routeToTarget();
    if (!path) break;
    const before = game.stats().steps;
    for (const dir of path) {
      game.move(...dir);
      const { x, y } = game.stats();
      route.push([x, y]);
      if (game.world.cell(x, y) === '~') sea++;
    }
    stops.push({ name: to, x: game.stats().x, y: game.stats().y, steps: game.stats().steps - before });
  }

  game.world.setTide(0); // the chart is drawn at mean water
  // chart: fit the route's bounding box (plus a margin) into the canvas
  const xs = route.map((p) => p[0]), ys = route.map((p) => p[1]);
  const minX = Math.min(...xs) - 6, maxX = Math.max(...xs) + 6;
  const minY = Math.min(...ys) - 3, maxY = Math.max(...ys) + 3;
  const chartH = H;
  const scale = Math.max((maxX - minX + 1) / W, (maxY - minY + 1) / chartH, 1);
  const offX = minX - (W * scale - (maxX - minX)) / 2, offY = minY - (chartH * scale - (maxY - minY)) / 2;
  const toScreen = ([x, y]) => [Math.floor((x - offX) / scale), Math.floor((y - offY) / scale)];
  const chart = [];
  for (let sy = 0; sy < chartH; sy++) {
    let line = '';
    for (let sx = 0; sx < W; sx++) {
      const c = game.world.cell(Math.floor(offX + (sx + 0.5) * scale), Math.floor(offY + (sy + 0.5) * scale));
      line += c === '@' ? '"' : c; // villages are marked by number below
    }
    chart.push([...line]);
  }
  for (const p of route) {
    const [sx, sy] = toScreen(p);
    if (chart[sy] && chart[sy][sx] !== undefined) chart[sy][sx] = '*';
  }
  const mark = (p, ch) => {
    const [sx, sy] = toScreen(p);
    if (chart[sy] && chart[sy][sx] !== undefined) chart[sy][sx] = ch;
  };
  mark(route[0], 'S');
  stops.forEach((s, i) => mark([s.x, s.y], String(i + 1)));
  const lines = chart.map((r) => r.join(''));

  const log = [`Ship's log, voyage ${seed}. Set out from a nameless beach.`];
  const events = [...EVENTS]; // each happening at most once per voyage
  stops.forEach((s, i) => {
    log.push(`Day ${i + 1}, ${WEATHER[Math.floor(rand() * WEATHER.length)]}: ${s.steps} leagues to ${s.name} (${i + 1}). ${events.splice(Math.floor(rand() * events.length), 1)[0]}`);
  });
  const total = route.length - 1;
  log.push(`${stops.length} postcards delivered, ${total} leagues, ${Math.round((100 * sea) / Math.max(1, total))}% of them rowed.`);
  lines.legend = 'S start  1-9 villages in order  * the route  (1 character = ' + scale.toFixed(1) + ' leagues)\n\n  ' + log.join('\n  ');
  lines.stops = stops;
  return lines;
}

module.exports = voyage;
