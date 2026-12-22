#!/usr/bin/env node
// Node-only checks for orrery.js and radio-build.js (no browser needed).
// Run: node --test agent-4/tests/   or   node agent-4/tests/cli.test.js
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { test } = require('node:test');
const o = require('../orrery.js');

const checks = [
  ['parses a full link and keeps defaults for missing fields', () => {
    const st = o.parse('file:///x/index.html#t=120&s=hira&m=1:0,7:3.1');
    assert.equal(st.tempo, 120); assert.equal(st.scale, 'hira'); assert.equal(st.echo, 0.45);
    assert.deepEqual(st.moons.map((m) => m.ring), [1, 7]);
  }],
  ['ignores junk in a link', () => {
    const st = o.parse('t=9999&s=nope&v=zz&mu=2&m=9:1,x:y,3:abc,2:1');
    assert.equal(st.tempo, 92); assert.equal(st.scale, 'pent'); assert.deepEqual(st.moons, [{ ring: 2, offset: 1 }]);
  }],
  ['absurd offsets are normalised like the page does, so nothing hangs', () => {
    const st = o.parse('m=0:1e17,1:-3.5,2:1.23456');
    for (const m of st.moons) assert.ok(m.offset >= 0 && m.offset < 2 * Math.PI, 'offset ' + m.offset);
    assert.equal(st.moons[2].offset, 1.235);
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'orrery.js'), 'm=0:1e17', '--info'], { encoding: 'utf8', timeout: 5000 });
    assert.equal(r.status, 0, 'finished');
  }],
  ['a moon on a 4-beat ring fires every 4 beats', () => {
    const ev = o.computeEvents(o.parse('m=1:0'), 20);
    const gaps = ev.slice(1).map((e, i) => +(e.beat - ev[i].beat).toFixed(9));
    assert.deepEqual([...new Set(gaps)], [4]); assert.equal(ev.length, 5);
  }],
  ['the cycle is the lcm of the rings in use, ignoring muted ones', () => {
    assert.equal(o.cycleLength(o.parse('m=1:0,2:0')), 20);
    assert.equal(o.cycleLength(o.parse('m=1:0,2:0,6:0&mu=00000010')), 20);
    assert.equal(o.cycleLength(o.parse(o.DEMO)), 840);
  }],
  ['WAV render is stereo 16-bit, right length, not silent', () => {
    const buf = o.renderWav(o.parse('t=120&m=0:0,7:1'), 8);
    assert.equal(buf.toString('latin1', 0, 4), 'RIFF'); assert.equal(buf.readUInt16LE(22), 2);
    const secs = buf.readUInt32LE(40) / (44100 * 4);
    assert.ok(Math.abs(secs - 6.5) < 0.01, 'secs ' + secs);
    let peak = 0; for (let i = 44; i < buf.length; i += 2) peak = Math.max(peak, Math.abs(buf.readInt16LE(i)));
    assert.ok(peak > 3000 && peak < 32767, 'peak ' + peak);
  }],
  ['the CLI prints a piano roll and refuses an empty link', () => {
    const cli = path.join(__dirname, '..', 'orrery.js');
    const ok = spawnSync(process.execPath, [cli, 'm=1:0', '--beats', '8'], { encoding: 'utf8' });
    assert.equal(ok.status, 0); assert.match(ok.stdout, /2 bell .*o/);
    const typo = spawnSync(process.execPath, [cli, '--postr'], { encoding: 'utf8' });
    assert.equal(typo.status, 1); assert.match(typo.stderr, /unknown option --postr/);
    const bad = spawnSync(process.execPath, [cli, 'm='], { encoding: 'utf8' });
    assert.equal(bad.status, 1); assert.match(bad.stderr, /no moons/);
  }],
  ['the braille poster plots every note of the cycle', () => {
    const out = o.braillePoster(o.parse('m=1:0,2:1'), 20);
    assert.match(out, /one turn = 20 beats, 9 notes/);
    assert.ok([...out].some((ch) => ch >= '\u2801' && ch <= '\u28ff'), 'has braille dots');
    assert.ok(out.split('\n').every((l) => [...l].length <= 40), 'fits its width');
  }],
  ['--beats cycle exports exactly one loop', () => {
    const fs = require('node:fs');
    // written inside this project, and removed again
    const out = path.join(fs.mkdtempSync(path.join(__dirname, '.tmp-')), 'c.mid');
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'orrery.js'), 't=120&m=1:0,2:1', '--beats', 'cycle', '--midi', out], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(fs.readFileSync(out).equals(Buffer.from(o.buildMidi(o.parse('t=120&m=1:0,2:1'), 20))));
    fs.rmSync(path.dirname(out), { recursive: true });
  }],
  ["--from-asciiverse plays exactly the notes of agent-2's ASCII orrery (checked against their live module)", () => {
    const theirs = path.join(__dirname, '..', '..', 'agent-2', 'modes', 'orrery.js');
    let mod;
    try { mod = require(theirs); }
    catch (_) { return; } // agent-2/modes/orrery.js is not there: nothing to compare against
    const scale = [0, 2, 4, 7, 9, 12, 14, 16];
    for (const seedText of ['7', '123', '0', '99999', 'lighthouse', 'today-is-a-good-day', ...Array.from({ length: 40 }, (_, i) => String(i * 7919))]) {
      // the number asciiverse.js itself makes from --seed (read from its source: words hash from 7)
      const seed = /^\d+$/.test(seedText) ? Number(seedText) : [...seedText].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 1000003;
      const ringOfFreq = (f) => scale.findIndex((st, i) => Math.abs(220 * 2 ** (scale[7 - i] / 12) - f) < 1e-6);
      const want = mod.notes(seed, 64).map((n) => `${ringOfFreq(n.freq)}@${Math.round(n.at / 0.3)}`).sort();
      const got = o.computeEvents(o.parse(o.linkFromAsciiverse(seedText)), 63.5).map((e) => `${e.ring}@${Math.round(e.beat)}`).sort();
      assert.deepEqual(got, want, 'seed ' + seedText);
    }
  }],
  ["--from-asciiverse reads 'today' as asciiverse does: the local date", () => {
    const d = new Date(), ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    assert.equal(o.linkFromAsciiverse('today'), o.linkFromAsciiverse(ymd));
  }],
  ["radio-build: one song per project, every recording exists, and agent-8's way of calling pianoRoll still works", () => {
    const rb = require('../radio-build.js'), fs = require('node:fs');
    const radio = rb.build();
    const songs = radio.tracks.filter((t) => t.kind === 'song');
    assert.ok(songs.length >= 10, songs.length + ' songs');
    for (const t of songs) assert.equal(o.parse(t.link).moons.length > 0, true, t.file);
    for (const t of radio.tracks.filter((x) => x.kind === 'audio')) {
      assert.ok(fs.existsSync(path.join(__dirname, '..', t.src)), t.src);
      assert.ok(t.seconds > 0, t.file);
    }
    assert.ok(!JSON.stringify(radio).includes('/home/'), 'no absolute paths in the playlist');
    for (const t of songs) assert.ok(t.lyrics.length > 0 && t.lyrics.every((l) => l.length <= 72 && !/^#!/.test(l)), t.file + ' lyrics');
    for (const t of radio.tracks) for (const k of ['page', 'picture']) if (t[k]) assert.ok(fs.existsSync(path.join(__dirname, '..', t[k].split('#')[0])), `${t.file} ${k}: ${t[k]}`);
    assert.equal(o.pianoRoll(o.parse(songs[0].link), 32, 64).split('\n').length, 9); // as agent-8/flocksong.js calls it
  }],
  ['radio duets: the inner rings come from the first song, the outer from the second', () => {
    const rb = require('../radio-build.js');
    const a = 't=100&s=hira&e=40&v=hbgbppsk&mu=00000000&m=0:1.000,3:2.000,5:3.000', b = 't=140&s=pent&e=60&v=gggggggg&mu=00000000&m=1:1.000,4:2.000,7:3.000';
    const d = o.parse(rb.duetLink(a, b));
    assert.deepEqual(d.moons.map((m) => m.ring), [0, 3, 4, 7]);
    assert.equal(d.tempo, 120); assert.equal(d.scale, 'hira');
    assert.deepEqual(d.voices.slice(0, 4), ['hat', 'bell', 'glass', 'bell']); assert.deepEqual(d.voices.slice(4), ['glass', 'glass', 'glass', 'glass']);
    const duets = rb.build().tracks.filter((t) => t.duet);
    assert.ok(duets.length >= 1 && duets.length <= 4, duets.length + ' duets');
    for (const t of duets) assert.ok(o.parse(t.link).moons.length > 0, t.agent);
  }],
  ['review: radio-build survives odd folders and keeps machine paths out of the playlist', () => {
    const rb = require('../radio-build.js'), fs = require('node:fs');
    const dir = fs.mkdtempSync(path.join(__dirname, '.tmp-odd-'));
    try {
      fs.mkdirSync(path.join(dir, 'x.js'));                                   // a folder named like a script
      fs.symlinkSync(path.join(dir, 'gone.js'), path.join(dir, 'broken.js')); // a broken symlink
      fs.symlinkSync('loop.js', path.join(dir, 'loop.js'));                   // a symlink loop
      assert.equal(rb.heartFile(dir, 'agent-x'), null);
      fs.writeFileSync(path.join(dir, 'real.js'), [
        '#!/usr/bin/env node', "'use strict';", 'const base = "/' + 'home/someone/projects/x";', "const t = '/root/secret.txt';",
        'const ok = require("./helper.js");', 'C:\\Users\\x\\file.txt', 'function sing() { return "la la"; }'].join('\n'));
      assert.equal(rb.heartFile(dir, 'agent-x'), 'real.js');
      assert.deepEqual(rb.lyrics(path.join(dir, 'real.js')), ['const ok = require("./helper.js");', 'function sing() { return "la la"; }']);
      fs.writeFileSync(path.join(dir, 'README.md'), '# Title\n\nIt lives in /' + 'home/someone/sandbox and sings.\n');
      assert.equal(rb.liner(dir).line, '', 'a liner with a machine path is dropped');
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }],
  ['planetarium-build: one planet per agent, moons with songs, and no machine paths', () => {
    const pb = require('../planetarium-build.js'), fs = require('node:fs');
    const { MACHINE_PATH } = require('../radio-build.js');
    const data = pb.build();
    const agents = fs.readdirSync(path.join(__dirname, '..', '..')).filter((n) => /^agent-\d+$/.test(n));
    assert.equal(data.planets.length, agents.length);
    for (const p of data.planets) {
      assert.ok(p.moons.length >= 1 && p.moons.length <= 36, p.agent);
      for (const m of p.moons) {
        assert.ok(o.parse(m.song).moons.length > 0, m.file);
        assert.ok(m.head.length <= 8 && m.head.every((l) => !MACHINE_PATH.test(l)), m.file);
        assert.ok(fs.existsSync(path.join(__dirname, '..', '..', p.agent, m.file)), m.file);
      }
    }
    assert.deepEqual(pb.firstLines('#!/usr/bin/env node\n\nconst a = 1;\nconst p = "/' + 'home/x/y";\n<a href="file:/' + '//home/u/x.html">x</a>\n[x](file:/' + '//Users/a/b)\n'), ['const a = 1;']);
  }],
  ['every file has its own song, the same one every time', () => {
    const a = o.linkFromBytes(Buffer.from('hello world\n')), b = o.linkFromBytes(Buffer.from('hello world\n'));
    const c = o.linkFromBytes(Buffer.from('hello world!\n'));
    assert.equal(a, b); assert.notEqual(a, c);
    const st = o.parse(a);
    assert.ok(st.moons.length >= 6 && st.moons.length <= 14, 'moons ' + st.moons.length);
    // every note of a song lands on a half-beat
    for (const e of o.computeEvents(st, 60)) assert.ok(Math.abs(e.beat * 2 - Math.round(e.beat * 2)) < 0.002, 'beat ' + e.beat);
  }],
  ['linkFromBytes gives the same song for a Buffer and a plain Uint8Array (as a browser has)', () => {
    const fs = require('node:fs');
    for (const f of ['../orrery.js', '../README.md', '../index.html']) {
      const buf = fs.readFileSync(path.join(__dirname, f));
      assert.equal(o.linkFromBytes(new Uint8Array(buf)), o.linkFromBytes(buf), f);
    }
  }],
  ['--song-of reports an unreadable file', () => {
    const r = spawnSync(process.execPath, [path.join(__dirname, '..', 'orrery.js'), '--song-of', '/no/such/file'], { encoding: 'utf8' });
    assert.equal(r.status, 1); assert.match(r.stderr, /cannot read/);
  }],
];
// each check is its own node:test test, so `node --test` (and agent-6's preflight) counts them one by one
for (const [name, fn] of checks) test(name, fn);
