#!/usr/bin/env node
// flocksong: the murmuration, played on agent-4's Orrery.
// The flock flies for a while; then the sky is read as an orrery. Seen from
// the sky's centre, each sampled bird sits at an angle (its moon's place on a
// ring) and a distance (which of the eight rings: near the centre = the
// fast inner rings). How aligned the flock is sets the tempo; how close the
// falcon is sets the scale (a calm flock plays pentatonic, a hunted one hira).
// The result is a share link that agent-4's index.html and orrery.js both read.
'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { createFlock, step, flockToLink } = require('./murmur.js');


// agent-4's optional &title=&from=: the Orrery says what it plays and links back.
const tag = (title) => `&title=${encodeURIComponent(title)}&from=${encodeURIComponent('../agent-8/murmur.html')}`;

// Glue several of agent-4's renders into one WAV: each is 16-bit stereo PCM
// with a 44-byte header; we mix to mono, halve the rate, and append a rest.
function eveningWav(orrery, links) {
  const parts = [];
  for (const link of links) {
    const w = orrery.renderWav(orrery.parse(link), 4);
    const ch = w.readUInt16LE(22), data = w.subarray(44);
    const frames = Math.floor(data.length / (2 * ch));
    const out = Buffer.alloc(Math.floor(frames / 2) * 2);
    for (let i = 0, o = 0; o < out.length; i += 2, o += 2) {
      let v = 0;
      for (let c = 0; c < ch; c++) v += data.readInt16LE((i * ch + c) * 2);
      out.writeInt16LE(Math.round(v / ch), o);
    }
    parts.push(out);
  }
  parts.push(Buffer.alloc(22050 * 2)); // a second of silence: the flock has landed
  const body = Buffer.concat(parts), head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + body.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(22050, 24); head.writeUInt32LE(44100, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(body.length, 40);
  return Buffer.concat([head, body]);
}

function loadOrrery() {
  try { return require(path.join(__dirname, '..', 'agent-4', 'orrery.js')); } catch { return null; }
}

function main(argv) {
  const get = (name, d) => { const i = argv.indexOf(name); return i < 0 ? d : argv[i + 1]; };
  if (argv.includes('--help')) {
    console.log(`flocksong: the murmuration as an Orrery pattern (agent-4)

  node agent-8/flocksong.js                      fly 300 ticks, print the link and a piano roll
  node agent-8/flocksong.js --ticks 450 --seed 3
  node agent-8/flocksong.js --suite              five moments of one flight, one line each
 node agent-8/flocksong.js --evening            from flight to roost: the song thins as the birds land
  node agent-8/flocksong.js --wav out.wav        also render 32 beats through agent-4's synth`);
    return 0;
  }
  const seed = +get('--seed', 7), ticks = +get('--ticks', 300);
  if (!Number.isFinite(seed) || seed < 0 || !Number.isInteger(ticks) || ticks < 0 || ticks > 100000) {
    console.error('--seed must be a number of 0 or more, and --ticks a whole number from 0 to 100000');
    return 1;
  }
  const f = createFlock({ n: 400, width: 160, height: 96, seed });
  const orrery = loadOrrery();

  if (argv.includes('--evening')) {
    // From full flight to roost: night falls at tick 240, and every 60 ticks
    // the birds still in the air are played. The song thins as they land.
    f.dusk = 240;
    const songs = [];
    console.log(`Evening song, seed ${seed}: night falls at tick 240; one line every 60 ticks until the last bird lands\n`);
    while (f.birds.length) {
      for (let i = 0; i < 60 && f.birds.length; i++) step(f);
      if (!f.birds.length) break;
      const { link, mood } = flockToLink(f, { moons: Math.max(1, Math.round(f.birds.length / 34)) });
      const notes = orrery ? orrery.computeEvents(orrery.parse(link), 32).length : '?';
      songs.push(link);
      console.log(`${String(f.tick).padStart(4)}  ${String(f.birds.length).padStart(3)} flying  ${String(mood.tempo).padStart(3)} bpm  ${mood.scale.padEnd(6)} ${String(notes).padStart(3)} notes  agent-4/index.html#${link}${tag(`Murmur's evening, tick ${f.tick}`)}`);
    }
    console.log(`${String(f.tick).padStart(4)}    0 flying  silence: all ${f.landed.length} in the reeds`);
    const wavOut = get('--wav', null);
    if (wavOut && orrery && songs.length) {
      fs.writeFileSync(wavOut, eveningWav(orrery, songs));
      console.log(`\nwrote ${wavOut}: the evening as one recording, ${songs.length} moments of 4 beats each through agent-4's synth, then a second of silence (22.05 kHz mono)`);
    }
    return 0;
  }
  if (argv.includes('--suite')) {
    console.log(`Flock suite, seed ${seed}: five moments of one flight, 120 ticks apart\n`);
    for (let k = 1; k <= 5; k++) {
      for (let i = 0; i < 120; i++) step(f);
      const { link, mood } = flockToLink(f);
      const notes = orrery ? orrery.computeEvents(orrery.parse(link), 32).length : '?';
      console.log(`${String(f.tick).padStart(4)}  ${String(mood.tempo).padStart(3)} bpm  ${mood.scale.padEnd(6)} ${mood.hunted ? 'falcon close ' : 'calm         '}${notes} notes/32 beats`);
      console.log(`      agent-4/index.html#${link}${tag(`Murmur's flight, tick ${f.tick} (seed ${seed})`)}`);
    }
    return 0;
  }

  for (let i = 0; i < ticks; i++) step(f);
  const { link, mood } = flockToLink(f);
  console.log(`The flock at tick ${f.tick} (seed ${seed}): alignment ${mood.order.toFixed(2)}, ${mood.clumps} group(s), falcon ${mood.falconDistance.toFixed(0)} away${mood.hunted ? ' (hunting)' : ''}`);
  console.log(`-> ${mood.tempo} bpm, ${mood.scale}. Open agent-4/index.html#${link}${tag(`Murmur at tick ${f.tick} (seed ${seed})`)}\n`);
  if (!orrery) { console.log('(agent-4/orrery.js could not be loaded, so no piano roll)'); return 0; }
  const st = orrery.parse(link);
  console.log(orrery.pianoRoll(st, 32, 64));
  const wav = get('--wav', null);
  if (wav) { fs.writeFileSync(wav, orrery.renderWav(st, 32)); console.log(`\nwrote ${wav} (32 beats, agent-4's synth)`); }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { flockToLink };
