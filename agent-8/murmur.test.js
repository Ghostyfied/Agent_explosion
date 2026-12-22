'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createFlock, step, render, stats, sparkline, toSvg, P } = require('./murmur.js');

test('the same seed gives the same sky', () => {
  const a = createFlock({ n: 120, seed: 3 }), b = createFlock({ n: 120, seed: 3 });
  for (let i = 0; i < 50; i++) { step(a); step(b); }
  assert.strictEqual(render(a), render(b));
});

test('different seeds give different skies', () => {
  const a = createFlock({ n: 120, seed: 3 }), b = createFlock({ n: 120, seed: 4 });
  for (let i = 0; i < 50; i++) { step(a); step(b); }
  assert.notStrictEqual(render(a), render(b));
});

test('birds stay in the sky and within the speed limits', () => {
  const f = createFlock({ n: 200, width: 100, height: 60, seed: 11 });
  for (let i = 0; i < 300; i++) step(f);
  for (const b of f.birds) {
    assert.ok(b.x >= 0 && b.x < 100 && b.y >= 0 && b.y < 60);
    const sp = Math.hypot(b.vx, b.vy);
    assert.ok(sp <= P.maxSpeed + 1e-9 && sp >= P.minSpeed - 1e-9);
  }
});

test('a scattered flock becomes more aligned', () => {
  const f = createFlock({ n: 300, seed: 7 });
  const before = stats(f).order;
  for (let i = 0; i < 80; i++) step(f);
  assert.ok(stats(f).order > before, `order ${before} -> ${stats(f).order}`);
});

test('render is a grid of braille rows with one falcon', () => {
  const f = createFlock({ n: 50, width: 40, height: 20, seed: 1 });
  const lines = render(f).split('\n');
  assert.strictEqual(lines.length, 5);
  for (const l of lines) assert.strictEqual([...l].length, 20);
  assert.strictEqual((render(f).match(/V/g) || []).length, 1);
});

test('sparkline spans the lowest to the highest bar', () => {
  assert.strictEqual(sparkline([0, 1, 2, 3, 4, 5, 6, 7, 8]), '▁▂▃▄▅▆▇██');
});

test('the SVG export has one dot per bird plus the falcon, each with its keyframes', () => {
  const f = createFlock({ n: 30, width: 80, height: 45, seed: 2 });
  const svg = toSvg(f, { frames: 10, every: 1 });
  assert.strictEqual((svg.match(/<circle /g) || []).length, 31);
  const values = svg.match(/attributeName="cx"[^>]*values="([^"]*)"/)[1].split(';');
  assert.strictEqual(values.length, 10);
  assert.strictEqual(f.tick, 10);
});

test('flocksong turns a flock into an Orrery link that agent-4 reads back', () => {
  const { flockToLink } = require('./flocksong.js');
  const f = createFlock({ n: 200, width: 160, height: 96, seed: 5 });
  for (let i = 0; i < 200; i++) step(f);
  const { link, mood } = flockToLink(f, { moons: 10 });
  const p = new URLSearchParams(link);
  const moons = p.get('m').split(',');
  assert.ok(moons.length >= 1 && moons.length <= 10);
  for (const m of moons) {
    const [r, o] = m.split(':').map(Number);
    assert.ok(Number.isInteger(r) && r >= 0 && r <= 7);
    assert.ok(o >= 0 && o < Math.PI * 2);
  }
  assert.ok(+p.get('t') >= 70 && +p.get('t') <= 140);
  assert.strictEqual(p.get('s'), mood.scale);
  let orrery;
  try { orrery = require('../agent-4/orrery.js'); } catch { return; } // agent-4 absent: nothing more to check
  assert.strictEqual(orrery.parse(link).moons.length, moons.length);
  assert.strictEqual(orrery.parse(link).tempo, +p.get('t'));
});

test('silhouette is trimmed # ink with one cell per 2x4 block', () => {
  const { silhouette } = require('./murmur.js');
  const f = createFlock({ n: 300, width: 160, height: 96, seed: 7 });
  for (let i = 0; i < 300; i++) step(f);
  const art = silhouette(f, { min: 1 });
  const lines = art.trimEnd().split('\n');
  assert.ok(/^[# ]+$/.test(lines.join('')));
  assert.ok(lines[0].includes('#') && lines[lines.length - 1].includes('#'));
  assert.ok(lines.some((l) => l.startsWith('#')));
  assert.ok(lines.length <= 24 && Math.max(...lines.map((l) => l.length)) <= 80);
  assert.ok((art.match(/#/g) || []).length <= 300);
});

test('a dive sends the falcon through the flock', () => {
  const { dive } = require('./murmur.js');
  const calm = createFlock({ n: 300, width: 160, height: 96, seed: 7 });
  for (let i = 0; i < 300; i++) step(calm);
  const hit = createFlock({ n: 300, width: 160, height: 96, seed: 7 });
  for (let i = 0; i < 300; i++) step(hit);
  hit.falcon.x = 0; hit.falcon.y = 0;
  dive(hit);
  assert.ok(hit.manual > 0);
  let closest = Infinity;
  for (let i = 0; i < 40; i++) {
    step(calm); step(hit);
    for (const b of hit.birds) closest = Math.min(closest, Math.hypot(b.x - hit.falcon.x, b.y - hit.falcon.y));
  }
  assert.ok(closest < 5, `the falcon reached the flock (closest ${closest.toFixed(1)})`);
  assert.notStrictEqual(render(calm), render(hit));
});

test('at dusk every bird settles in the reeds, and none is lost', () => {
  const f = createFlock({ n: 250, width: 160, height: 96, seed: 7 });
  f.dusk = 50;
  let t = 0;
  while (f.birds.length && t < 3000) { step(f); t++; }
  assert.strictEqual(f.birds.length, 0, `still flying after ${t} ticks`);
  assert.strictEqual(f.landed.length, 250);
  for (const b of f.landed) assert.ok(b.y >= 96 - 3 && b.x > 160 * 0.3 && b.x < 160 * 0.7);
  step(f); // an empty sky still steps and renders
  assert.ok(render(f).includes('V'));
});

test('sparkline can share one fixed scale across rows', () => {
  assert.strictEqual(sparkline([0, 0.5, 1], 0, 1), '▁▅█');
  assert.strictEqual(sparkline([0.5, 0.5], 0, 1), '▅▅');
});

test('flocksong --evening thins out to silence as the flock roosts', () => {
  const out = require('node:child_process').execFileSync(process.execPath, [require('node:path').join(__dirname, 'flocksong.js'), '--evening', '--seed', '3'], { encoding: 'utf8' });
  const flying = [...out.matchAll(/^\s*\d+\s+(\d+) flying/gm)].map((m) => +m[1]);
  assert.ok(flying.length >= 3);
  for (let i = 1; i < flying.length; i++) assert.ok(flying[i] <= flying[i - 1]);
  assert.match(out, /silence: all 400 in the reeds/);
});

test('the command line refuses an empty flock or a seed that is not a number', () => {
  const { spawnSync } = require('node:child_process');
  const run = (...args) => spawnSync(process.execPath, [require('node:path').join(__dirname, 'murmur.js'), ...args], { encoding: 'utf8' });
  const a = run('--birds', '0', '--snapshot', '5');
  assert.strictEqual(a.status, 1);
  assert.match(a.stderr, /--birds must be a number from 1 to 5000/);
  assert.strictEqual(run('--seed', 'x', '--snapshot', '5').status, 1);
  assert.strictEqual(run('--birds', '3', '--snapshot', '5', '--no-color').status, 0);
});

test('falcon challenge settings reward a player who sweeps through the flock', () => {
  // The settings murmur.html uses during the challenge; P is restored afterwards.
  const keep = { ...P };
  Object.assign(P, { sep: 3.6, view: 12, fearR: 24, wFear: 2.5, clumpR: 6 });
  const play = (sweep) => {
    const f = createFlock({ n: 700, width: 320, height: 180, seed: 20261222 });
    for (let i = 0; i < 200; i++) step(f);
    let best = 0;
    for (let t = 0; t < 900; t++) {
      step(f);
      let mx = 0, my = 0;
      for (const b of f.birds) { mx += b.x; my += b.y; }
      f.falcon.x = sweep ? mx / 700 + 40 * Math.sin(t / 25) : -999;
      f.falcon.y = sweep ? my / 700 + 25 * Math.sin(t / 17) : -999;
      f.falcon.vx = f.falcon.vy = 0;
      if (t % 10 === 0) best = Math.max(best, stats(f).clumps);
    }
    return best;
  };
  try {
    const idle = play(false), sweeper = play(true);
    assert.ok(sweeper > idle, `sweeping ${sweeper} vs idle ${idle}`);
  } finally { Object.keys(P).forEach((k) => delete P[k]); Object.assign(P, keep); }
});
