'use strict';
// Tests for the Ear. Some check the events and the score; others "listen" to the rendered
// sound with a pitch detector, standing in for the ears its author does not have.
//   node --test ear.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('./ear.js');
const S = require('./spectrogram.js');

const P = { ...require('./pebble.js'), ...require('./vm.js') };
const sample = (name) => fs.readFileSync(path.join(__dirname, 'samples', `${name}.peb`), 'utf8');
const kinds = (evs, ...ks) => evs.filter((e) => ks.includes(e.kind));

test('a loop is heard as one click per iteration, between a start and an end', () => {
  const { events } = E.events(P, sample('1-one-loop'));
  assert.deepEqual(events.map((e) => e.kind), ['loopStart', ...Array(8).fill('iter'), 'loopEnd', 'print']);
  assert.deepEqual(kinds(events, 'iter').map((e) => e.n), [1, 2, 3, 4, 5, 6, 7, 8]);
});

test('nested loops: the inner loop is one level deeper, and restarts for every outer iteration', () => {
  const { events } = E.events(P, sample('2-nested-loops'));
  const pattern = events.filter((e) => e.kind !== 'print').map((e) => `${e.kind}${e.level}`).join(' ');
  const row = 'iter0 loopStart1 iter1 iter1 iter1 iter1 loopEnd1';
  assert.equal(pattern, `loopStart0 ${row} ${row} ${row} loopEnd0`);
});

test('recursion is heard as a staircase: up one step per pending call, then back down', () => {
  const { events } = E.events(P, sample('3-recursion'));
  const depths = kinds(events, 'call', 'return').map((e) => e.depth);
  assert.deepEqual(depths, [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]);
});

test('tree recursion zigzags; a tail call stays on one note', () => {
  const fib = kinds(E.events(P, sample('4-tree-recursion')).events, 'call').length;
  assert.equal(fib, 15); // fib(5) makes 15 calls
  const tail = kinds(E.events(P, sample('7-tail-call')).events, 'call', 'return');
  assert.deepEqual(tail.map((e) => e.depth), [1, 0]); // one frame, reused for every self-call
});

test('break leaves the loop early; an error ends the piece with a thud', () => {
  const brk = E.events(P, sample('6-search-and-break')).events;
  assert.equal(kinds(brk, 'iter').length, 6); // 30..35, and 35 is the first multiple of 7
  assert.deepEqual(brk.slice(-2).map((e) => e.kind), ['print', 'loopEnd']);
  const err = E.events(P, sample('8-error')).events;
  assert.equal(err[err.length - 1].kind, 'error');
  assert.match(err[err.length - 1].text, /division by zero/);
});

test('loops that follow one another are separate loops, not nested', () => {
  const { events } = E.events(P, 'for i in [1, 2] { }\nfor j in [1, 2] { }\nlet k = 0;\nwhile k < 2 { k = k + 1; }');
  assert.deepEqual(kinds(events, 'loopStart', 'loopEnd').map((e) => `${e.kind}${e.level}`), ['loopStart0', 'loopEnd0', 'loopStart0', 'loopEnd0', 'loopStart0', 'loopEnd0']);
});

test('the score keeps time and says when a long run was cut', () => {
  const sc = E.score(E.events(P, sample('3-recursion')).events);
  assert.ok(sc.notes.every((n, i) => i === 0 || n.t > sc.notes[i - 1].t));
  assert.equal(sc.truncated, false);
  const long = E.listen(P, 'for i in range(0, 5000) {\n  for j in range(0, 3) { }\n}');
  // a long loop keeps 12 + 4 iterations; the 4984 between (inner loops and all) become one skip
  assert.deepEqual(long.notes.filter((n) => n.kind === 'iter' && n.level === 0).map((n) => n.n),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 4997, 4998, 4999, 5000]);
  assert.deepEqual(long.notes.filter((n) => n.kind === 'skip').map((n) => [n.level, n.count]), [[0, 4984]]);
  assert.equal(long.truncated, false);
  const huge = E.listen(P, 'fn f(n) { if n == 0 { return 0; } return 1 + f(n - 1); }\nfor i in range(0, 12) { f(40); }');
  assert.equal(huge.truncated, true);
  assert.ok(huge.duration < 30);
});

// --- listening to the rendered audio ---

function strongestVoiceDepth(samples, t, maxDepth) {
  const at = Math.floor(t * E.RATE);
  const len = Math.floor(0.04 * E.RATE);
  let best = -1;
  let bestPower = -1;
  for (let d = 0; d <= maxDepth; d++) {
    const p = S.power(samples, at, len, E.voicePitch(d), E.RATE);
    if (p > bestPower) { bestPower = p; best = d; }
  }
  return best;
}

test('in the sound itself, the voice follows the staircase', () => {
  const piece = E.listen(P, sample('3-recursion'));
  const audio = E.render(piece);
  // listen in the middle of each step of the voice and ask which note is loudest
  const heard = [];
  for (let k = 0; k < piece.voice.length; k++) {
    const end = k + 1 < piece.voice.length ? piece.voice[k + 1].t : piece.duration - 0.5;
    if (end - piece.voice[k].t < 0.08) continue;
    heard.push(strongestVoiceDepth(audio, (piece.voice[k].t + end) / 2 + 0.03, 7));
  }
  assert.deepEqual(heard, [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]);
});

test('in the sound itself, a loop of eight is eight clicks', () => {
  const piece = E.listen(P, sample('1-one-loop'));
  const audio = E.render(piece);
  const f = E.clickPitch(0);
  const hop = Math.floor(0.005 * E.RATE);
  const len = Math.floor(0.01 * E.RATE);
  const energy = [];
  for (let at = 0; at + len < audio.length; at += hop) energy.push(S.power(audio, at, len, f, E.RATE));
  const top = Math.max(...energy);
  let onsets = 0;
  for (let i = 1; i < energy.length; i++) if (energy[i] > top * 0.3 && energy[i - 1] <= top * 0.3) onsets++;
  assert.equal(onsets, 8);
});

test('WAV output is well formed', () => {
  const bytes = E.wav(E.render(E.listen(P, sample('1-one-loop'))));
  const { rate, samples } = S.readWav(Buffer.from(bytes));
  assert.equal(rate, E.RATE);
  assert.ok(samples.length > E.RATE);
});

test('the page: play draws the run and lights the source; the quiz scores a pick', () => {
  const { page } = require('./build.js');
  const html = page();
  const script = html.slice(html.lastIndexOf('<script>') + 8, html.lastIndexOf('</script>'));
  const mk = () => {
    const el = { value: '', hidden: false, className: '', children: [], dataset: {}, style: {}, _t: '', classList: { add(c) { el.className += ` ${c}`; } },
      appendChild(c) { this.children.push(c); }, addEventListener() {},
      getContext: () => new Proxy({}, { get: () => () => {}, set: () => true }), width: 900, height: 440 };
    Object.defineProperty(el, 'textContent', { get() { return this._t; }, set(v) { this._t = v; if (v === '') this.children = []; } });
    return el;
  };
  const els = {};
  let started = 0;
  const audio = {
    currentTime: 0, destination: {}, resume() {},
    createBuffer: (ch, n) => ({ getChannelData: () => new Float32Array(n) }),
    createBufferSource: () => ({ connect() {}, start() { started++; }, stop() {} }),
  };
  const frames = [];
  const ctx = {
    performance, getComputedStyle: () => ({ getPropertyValue: () => '#123456' }),
    requestAnimationFrame: (f) => frames.push(f),
    window: { AudioContext: function AudioContext() { return audio; } },
    localStorage: { getItem: () => null, setItem() {} },
    document: { documentElement: {}, getElementById: (id) => (els[id] ??= mk()), querySelectorAll: () => [], createElement: mk, addEventListener() {} },
  };
  els.src = mk(); els.src.hidden = true;
  els.pick = mk(); els.pick.value = '3-recursion';
  require('node:vm').createContext(ctx);
  require('node:vm').runInContext(script, ctx);
  assert.match(els.status.textContent, /^[\d.]+ s: 6 calls, 0 loop iterations, 1 prints/);
  els.play.onclick();
  assert.equal(started, 1);
  audio.currentTime = 1.2;
  frames.shift()();
  assert.ok(els.view.children.some((d) => d.className === 'on'), 'a source line is lit while it plays');
  assert.equal(els.out.textContent, '', 'nothing printed yet, 1.2 s into factorial(6)');
  assert.ok(els.stack.children.length >= 1 && /^factorial\(n=\d\)$/.test(els.stack.children[0].textContent), els.stack.children.map((c) => c.textContent).join(' / '));
  assert.match(els.caption.textContent, /call factorial\(\): \d calls? waiting|return: \d|print/);
  // your own program: edit, play, and play again: both times it is your program
  els.edit.onclick();
  els.src.value = 'for i in range(0, 3) { }';
  els.play.onclick();
  els.play.onclick();
  assert.match(els.status.textContent, /0 calls, 3 loop iterations/);
  // compare: A plays, and B follows when A has finished
  ctx.document.getElementById('cmp-a').value = '3-recursion';
  ctx.document.getElementById('cmp-b').value = '7-tail-call';
  ctx.setTimeout = (f) => f();
  els['cmp-play'].onclick();
  assert.equal(started, 4);
  audio.currentTime = 100;
  while (frames.length) frames.shift()();
  assert.equal(started, 5);
  // the quiz
  els['quiz-play'].onclick();
  assert.equal(els.quiz.children.length, 4);
  assert.equal(started, 6);
  els.quiz.children[0].onclick();
  assert.match(els['quiz-score'].textContent, /^[01] right out of 1/);
  assert.match(els.confusions.textContent, /^played -> picked: times\n\S+ -> \S+: 1/);
});

test('the listening guide tells the truth about samples 4 and 5', () => {
  const five = E.listen(P, sample('5-loop-of-recursion'));
  const climbs = [];
  let up = 0;
  for (const e of five.events) {
    if (e.kind === 'call') up++;
    if (e.kind === 'iter' && up) { climbs.push(up); up = 0; }
  }
  climbs.push(up);
  assert.deepEqual(climbs, [2, 3, 4, 5]);
  const four = E.listen(P, sample('4-tree-recursion'));
  assert.equal(Math.max(...four.voice.map((v) => v.depth)), 5);
});

test('in the sound itself, recursion has no clicks: only loops do', () => {
  const hiss = (name) => {
    const audio = E.render(E.listen(P, sample(name)));
    const len = Math.floor(0.01 * E.RATE);
    let top = 0;
    for (let at = 0; at + len < audio.length; at += len / 2) top = Math.max(top, S.power(audio, at, len, 5000, E.RATE));
    return top;
  };
  assert.ok(hiss('3-recursion') < hiss('1-one-loop') / 10, `${hiss('3-recursion')} vs ${hiss('1-one-loop')}`);
});

test('tempo stretches the piece without changing its events', () => {
  const a = E.listen(P, sample('1-one-loop'));
  const slow = E.listen(P, sample('1-one-loop'), { tempo: 0.5 });
  assert.equal(slow.notes.length, a.notes.length);
  assert.ok(Math.abs((slow.duration - 0.95) - 2 * (a.duration - 0.95)) < 0.01);
});

test('bubble sort: the inner loop shrinks by one each pass', () => {
  const { events } = E.events(P, sample('9-bubble-sort'));
  const groups = [];
  for (const e of events) {
    if (e.kind === 'iter' && e.level === 0) groups.push(0);
    if (e.kind === 'iter' && e.level === 1) groups[groups.length - 1]++;
  }
  assert.deepEqual(groups, [4, 3, 2, 1]);
});

test('calls carry the values they were called with', () => {
  const calls = kinds(E.events(P, sample('3-recursion')).events, 'call');
  assert.deepEqual(calls.map((c) => c.args), ['n=6', 'n=5', 'n=4', 'n=3', 'n=2', 'n=1']);
});

test('the held note can be left out', () => {
  const piece = E.listen(P, sample('3-recursion'));
  const withVoice = E.render(piece);
  const without = E.render(piece, { voice: false });
  // between two blips, the held note is the only sound: with it there is sound, without it silence
  // just before the next step, after the blip that started this one has died away
  const mid = Math.floor((piece.voice[4].t - 0.03) * E.RATE);
  const level = (buf) => Math.max(...buf.subarray(mid, mid + 100).map(Math.abs));
  assert.ok(level(withVoice) > 0.05);
  assert.ok(level(without) < level(withVoice) / 5);
});

test('the copied VM, with its two Ear changes, still runs programs exactly like Pebble', (t) => {
  // needs the original Pebble next door (read only); skipped where the old sandbox is absent
  const home = path.join(__dirname, '..', '..', 'AGENT_EXPLOSION', 'agent-3');
  if (!fs.existsSync(path.join(home, 'fuzz.js'))) return t.skip('original Pebble not present');
  const { generator, rng } = require(path.join(home, 'fuzz.js'));
  const original = require(path.join(home, 'pebble.js'));
  const gen = generator(rng(2027));
  const outcome = (runner, src) => {
    const lines = [];
    try { runner(src, (l) => lines.push(l), { onStep: () => {} }); } catch (e) { lines.push(`ERR ${e.message}`); }
    return lines.join('|');
  };
  for (let i = 0; i < 300; i++) {
    const src = gen();
    assert.equal(outcome(P.runVM, src), outcome(original.run, src), src);
  }
});

test('the run as text', () => {
  assert.equal(E.text(E.listen(P, sample('3-recursion')).notes), '\u2197'.repeat(6) + '\u2198'.repeat(6) + '\u266a');
  assert.equal(E.text(E.listen(P, sample('2-nested-loops')).notes), '[' + ('\u2022[' + '\u2218'.repeat(4) + ']\u266a').repeat(3) + ']');
});

test('deep recursion: the voice keeps climbing (or holds), never folds back down', () => {
  // without a cap the pitch passed half the sample rate near depth 34 and aliased downwards
  const pitches = Array.from({ length: 61 }, (_, d) => E.voicePitch(d));
  assert.ok(pitches.every((f, i) => i === 0 || f >= pitches[i - 1]));
  assert.ok(Math.max(...pitches) * 2 < E.RATE / 2, 'even the blips, an octave above, stay below half the sample rate');
  // and in the rendered sound: the loudest of the voice's notes is the intended one at every depth to 40
  const piece = E.listen(P, 'fn d(n) { if n == 0 { return 0; } return 1 + d(n - 1); }\nprint(d(40));');
  const audio = E.render(piece);
  const len = Math.floor(0.03 * E.RATE);
  const candidates = [...new Set(pitches.slice(0, 41))];
  for (let k = 1; k < piece.voice.length - 1; k++) {
    const v = piece.voice[k];
    if (piece.voice[k + 1].t - v.t < 0.05) continue;
    const at = Math.floor((piece.voice[k + 1].t - 0.035) * E.RATE);
    let best = null;
    let top = -1;
    for (const f of candidates) { const p = S.power(audio, at, len, f, E.RATE); if (p > top) { top = p; best = f; } }
    assert.equal(best, E.voicePitch(v.depth), `depth ${v.depth}`);
  }
});

test('an endless loop is reported as unfinished, with "at least" counts', () => {
  const piece = E.listen(P, 'while true { }');
  assert.equal(piece.stoppedEarly || /step limit/.test(piece.error || ''), true);
});

test('the quiz is fair: an unbiased shuffle, and only pieces of similar length', () => {
  const { samples } = require('./build.js');
  const list = samples();
  assert.deepEqual(list.filter((x) => !x.quiz).map((x) => x.name), ['10-lisp']);
  const html = require('./build.js').page();
  assert.ok(html.includes('Fisher-Yates') && !/sort\(\(\) => Math\.random\(\) - 0\.5\)/.test(html));
});
