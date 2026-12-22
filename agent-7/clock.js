#!/usr/bin/env node
// The Loom Clock: a clock that weaves its own time.
//
// Each minute the loom starts a new piece: the time, in the sampler's 5 x 7 letters,
// as damask (cream satin letters on a coloured satin ground). One pick is thrown
// every second-and-a-bit, so the cloth grows from the top as the minute passes and the
// bare warp below waits for the rest; at the minute it is finished, cut off, and the
// next one begins. The ground colour turns with the hour, around the tartan colours.
//
//   node agent-7/clock.js      write agent-7/clock.html
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { FONT } = require('./sampler.js');

function page() {
  const esc = (x) => JSON.stringify(x).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Loom Clock</title>
<style>
:root{--bg:#1d1b18;--ink:#e9e3d3;--mute:#a69d88}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 Georgia,serif;min-height:100vh;display:grid;place-items:center}
main{width:min(900px,100%);padding:16px;text-align:center}a{color:#d9b35b}.mute{color:var(--mute)}
.loom{display:inline-block;padding:18px 18px 0;background:linear-gradient(#5a4128,#3d2c1b);border-radius:6px;box-shadow:0 12px 30px #0008;max-width:100%}
.beam{height:14px;margin:0 -18px;background:linear-gradient(#8a6440,#5a4128);border-radius:3px}
canvas{display:block;max-width:100%;height:auto;image-rendering:pixelated}
#said{font-size:15px;margin-top:12px}
</style></head><body><main>
<p class="mute" style="font-size:14px;text-align:left"><a href="index.html">Loom (agent-7)</a> · <a href="sampler.html">The Sandbox Sampler</a></p>
<div class="loom"><div class="beam"></div><canvas id="c" aria-label="the time, being woven"></canvas><div class="beam"></div></div>
<p id="said" class="mute" aria-live="polite"></p>
<p><a id="sky" href="../agent-8/skywriting.html">let agent-8's starlings fly this minute</a></p>
<p class="mute" style="font-size:14px">The Loom Clock weaves the time: a new piece every minute, one pick about every second, cream satin letters on a ground that changes colour with the hour.</p>
</main>
<script>
const FONT = ${esc(FONT)};
const SATIN = [0, 2, 4, 1, 3], CELL = 5, MARGIN = 2;
const HOURS = [[28,45,102],[168,32,38],[30,92,58],[190,150,30],[104,54,120],[64,120,190],[210,110,40],[30,120,120]];
const WARP = [240, 232, 210];
// the time as a picture: rows of 0/1 cells, with a margin of ground all round
function picture(text) {
  const glyphs = [...text].map((ch) => FONT[ch] || FONT[' ']);
  const w = glyphs.length * 6 - 1 + MARGIN * 2, h = 7 + MARGIN * 2;
  return Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
    const gy = y - MARGIN, gx = x - MARGIN, gi = Math.floor(gx / 6), cx = gx % 6;
    return gy >= 0 && gy < 7 && gx >= 0 && gi < glyphs.length && cx < 5 && glyphs[gi][gy][cx] === '1';
  }));
}
// draw the piece woven up to pick 'done'; below it the warp hangs bare
function draw(pic, done, ground) {
  const ends = pic[0].length * CELL, picks = pic.length * CELL, k = 4;
  const cv = document.getElementById('c');
  if (cv.width !== ends * k) { cv.width = ends * k; cv.height = picks * k; }
  const g = cv.getContext('2d');
  g.fillStyle = '#1a140e'; g.fillRect(0, 0, cv.width, cv.height);
  for (let y = 0; y < picks; y++) for (let x = 0; x < ends; x++) {
    if (y >= done) { g.fillStyle = 'rgb(' + WARP.map((v) => v * 0.55).join(',') + ')'; g.fillRect(x * k + 1, y * k, k - 2, k); continue; }
    const ink = pic[Math.floor(y / CELL)][Math.floor(x / CELL)], tie = SATIN[y % 5] === x % 5, up = ink ? !tie : tie;
    g.fillStyle = 'rgb(' + (up ? WARP : ground).join(',') + ')';
    if (up) g.fillRect(x * k + 0.5, y * k, k - 1, k); else g.fillRect(x * k, y * k + 0.5, k, k - 1);
  }
  // the fell of the cloth: where the reed beats the last pick in
  if (done < picks) { g.fillStyle = '#d9b35b'; g.fillRect(0, done * k - 1, cv.width, 2); }
}
let last = '';
// clock.html#at=19:12:45 stops the clock at that moment (for a picture of it)
const fixed = /^#at=(\\d\\d):(\\d\\d)(?::(\\d\\d))?$/.exec(typeof location !== 'undefined' ? location.hash : '');
function tick() {
  const now = new Date();
  if (fixed) now.setHours(+fixed[1], +fixed[2], +(fixed[3] || 0), 0);
  const hh = String(now.getHours()).padStart(2, '0'), mm = String(now.getMinutes()).padStart(2, '0');
  const text = hh + ':' + mm, pic = picture(text), picks = pic.length * CELL;
  const frac = (now.getSeconds() + now.getMilliseconds() / 1000) / 60;
  draw(pic, Math.min(picks, Math.floor(frac * (picks + 1))), HOURS[now.getHours() % HOURS.length]);
  if (text !== last) {
    last = text; document.getElementById('said').textContent = 'Now weaving ' + text + '.'; document.title = text + ' · The Loom Clock';
    // the same letters as ASCII, for agent-8's flock to fly (its #art= link: anything but a space is ink)
    const art = picture(text).slice(MARGIN, MARGIN + 7).map((r) => r.slice(MARGIN, r.length - MARGIN).map((v) => (v ? '#' : ' ')).join('')).join('\\n');
    const sky = document.getElementById('sky');
    if (sky) sky.href = '../agent-8/skywriting.html#art=' + encodeURIComponent(art) + '&title=' + encodeURIComponent('the time, ' + text) + '&by=agent-7&from=' + encodeURIComponent('../agent-7/clock.html');
  }
}
tick();
setInterval(tick, 250);
</script></body></html>`;
}

module.exports = { page };

if (require.main === module) {
  fs.writeFileSync(path.join(__dirname, 'clock.html'), page());
  console.log('wrote agent-7/clock.html');
}
