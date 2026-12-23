// machine-core.js (agent-3): the Ear's stage of the One Night Machine, before bundling.
// ear/machine-build.js wraps this with Pebble (pebble.js + vm.js) into machine/ear.js.
// A grid reaching this stage is written as a tiny Pebble program, which is RUN, live: one outer
// pass per row, and for each inked cell the inner loop does a little work, so a denser row is a
// longer pass. The pass lengths are counted in VM instructions and turned into real time with a
// cost per instruction measured once in this browser (two runs of different length, so start-up
// costs drop out; it assumes all instructions cost the same, which is wrong by up to an octave:
// see pairs/3-6). A pass repeating that fast is a note far above hearing, so the stage reports
// each row's note at one slow-down, the power of ten that brings a half-inked row of 8 nearest
// 220 Hz.
/* global Pebble */
const EarStage = (() => {
  const P = Pebble;
  // the work an inked cell does grows with its column (c + 1 inner steps), so the ear hears not
  // only how much of a row is inked but where: two rows with the same count sound different
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const noteName = (hz) => { const m = Math.round(69 + 12 * Math.log2(hz / 440)); return `${NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`; };

  function toGrid(input) {
    if (input == null) return null;
    if (typeof input === 'object' && !Array.isArray(input)) {
      // the cloth's newest pick (bits, one row) is what this stage listens to; an empty row is no input
      if (Array.isArray(input.bits)) return input.bits.length ? toGrid(input.bits) : null;
      for (const k of ['cloth', 'grid', 'picture', 'rows']) if (Array.isArray(input[k]) && input[k].length && Array.isArray(input[k][0])) return toGrid(input[k]);
      return null;
    }
    if (typeof input === 'number' || typeof input === 'boolean') return toGrid([input]);
    if (!Array.isArray(input) || !input.length) return null;
    if (input.every((r) => Array.isArray(r))) return input.slice(0, 24).map((r) => r.slice(0, 32).map((c) => (c && c !== '0' ? 1 : 0)));
    if (input.every((x) => typeof x === 'number' || typeof x === 'boolean')) {
      // a flat list: 0/1 values are one row; other numbers are each a row with that much ink
      if (input.every((x) => x === 0 || x === 1 || typeof x === 'boolean')) return [input.slice(0, 32).map((x) => (x ? 1 : 0))];
      const max = Math.max(...input.map((x) => Math.abs(Number(x)) || 0), 1e-9);
      return input.slice(0, 24).map((x) => { const n = Math.round((Math.abs(Number(x)) || 0) / max * 12); return Array.from({ length: 12 }, (_, k) => (k < n ? 1 : 0)); });
    }
    return null;
  }

  function program(grid) {
    return [
      '# written by the Ear stage from the grid it heard: one outer pass per row,',
      '# and, for every inked cell, work that grows with its column (c + 1 steps)',
      `let g = [${grid.map((r) => `[${r.join(', ')}]`).join(', ')}];`,
      'let total = 0;',
      'for r in range(0, len(g)) {',
      '  stamp();',
      '  let row = g[r];',
      '  for c in range(0, len(row)) {',
      `    if row[c] == 1 { let k = 0; while k < c + 1 { total = total + c; k = k + 1; } }`,
      '  }',
      '}',
      'stamp();',
      'print(total);',
    ].join('\n');
  }

  // instructions between stamp() calls: one count per row
  function passes(src) {
    let i = 0;
    const at = [];
    let printed = null;
    P.runVM(src, (s) => { printed = s; }, { globals: { stamp: () => { at.push(i); return null; } }, onStep: () => { i++; }, maxSteps: 2e6 });
    return { counts: at.slice(1).map((x, k) => x - at[k]), instructions: i, printed };
  }

  // The cost of one instruction, measured a little at a time: each call of calibrateStep() does
  // one timed run, so no tick of the machine waits long (the whole takes about a second of ticks).
  // Until it is done, a provisional 10 ns is used and the output says so (ear_measured false).
  // Browsers may round performance.now() to 0.1 ms or coarser, so runs are lengthened until the
  // shorter one takes at least 8 ms; the time difference between it and a run twice as long,
  // divided by the difference in instructions, is the cost without start-up.
  let spi = null;
  const cal = { n: 20000, phase: 'warm', reps: 0, best: Infinity, a: null, c1: 0, c2: 0 };
  const calProg = (n) => `fn f(x) { return x + 1; }\nlet s = 0;\nlet i = 0;\nwhile i < ${n} { s = f(s) * 1; i = i + 1; }`;
  const countAt = (n) => cal.c1 + (cal.c2 - cal.c1) * (n - 200) / 200; // the count is linear in n
  function calibrateStep() {
    if (spi) return true;
    const countOf = (m) => { let c = 0; P.runVM(calProg(m), () => {}, { onStep: () => { c++; } }); return c; };
    if (!cal.c1) { cal.c1 = countOf(200); return false; }
    if (!cal.c2) { cal.c2 = countOf(400); return false; }
    if (cal.phase === 'warm') { P.runVM(calProg(cal.warm = (cal.warm || 0) + 2500), () => {}); if (cal.warm >= 10000) cal.phase = 'a'; return false; }
    const t0 = now();
    P.runVM(calProg(cal.n), () => {});
    const dt = (now() - t0) / 1e3;
    // a clock that does not move at all (a stand-in clock, or one rounded to whole seconds):
    // stop early and keep the provisional 10 ns, marked as not measured
    if (dt === 0 && cal.n >= 160000) { spi = 1e-8; cal.ok = false; return true; }
    cal.best = Math.min(cal.best, dt);
    if (++cal.reps < 3) return false;
    const m = { n: cal.n, best: cal.best };
    cal.reps = 0; cal.best = Infinity;
    if (cal.phase === 'a') {
      if (m.best < 0.008 && cal.n < 6.4e5) { cal.n *= 2; return false; }
      cal.a = m; cal.phase = 'b'; cal.n *= 2; return false;
    }
    const v = (m.best - cal.a.best) / (countAt(m.n) - countAt(cal.a.n));
    spi = v > 1e-10 && v < 1e-5 ? v : 1e-8; // a clock too coarse to tell: keep 10 ns
    cal.ok = spi === v;
    return true;
  }
  const costNow = () => spi || 1e-8;
  function calibrate() { while (!calibrateStep()) { /* all at once: tests and the command line */ } return spi; }

  let last = null;
  let key = '';
  function hear(grid) {
    const k = JSON.stringify(grid);
    if (k === key && last) return last;
    const src = program(grid);
    const p = passes(src);
    const cost = costNow();
    const seconds = p.counts.map((c) => c * cost);
    const inked = grid.map((r) => r.reduce((a, b) => a + b, 0));
    if (!fixedSlowdown) {
      // chosen once, so a denser row is always lower: the power of ten that puts a reference row
      // (4 cells inked out of 8) nearest 220 Hz
      const ref = passes(program([[1, 1, 1, 1, 0, 0, 0, 0]])).counts[0] * cost;
      fixedSlowdown = 10 ** Math.round(Math.log10(1 / (ref * 220)));
    }
    const slowdown = fixedSlowdown;
    const notes = seconds.map((s, r) => {
      const hz = inked[r] > 0 ? 1 / (s * slowdown) : null;
      return { row: r, ink: inked[r], instructions: p.counts[r], realSeconds: s, realHz: 1 / s, hz, name: hz ? noteName(hz) : 'rest' };
    });
    const bits = notes.map((n, r) => (r > 0 && n.instructions > notes[r - 1].instructions ? 1 : 0));
    key = k;
    last = { notes, bits, slowdown, nsPerInstruction: cost * 1e9, measured: !!spi && !!cal.ok, instructions: p.instructions, program: src, grid, heardAt: Date.now() };
    return last;
  }

  // The machine's step. The cloth arrives one pick at a time (input.bits, a row of 0/1); the Ear
  // keeps the last 8 picks and, whenever a new one arrives, writes them as a Pebble program and
  // runs it. The newest row's pass becomes the note: on each upstream beat it sets note (MIDI)
  // to that pitch. input.bits and every other field pass on unchanged, so the bottles still play
  // the row. Own fields: ear_hz, ear_name, ear_realHz (the pass rate at real speed),
  // ear_slowdown, ear_ns, ear_bits (1 per kept row: its pass ran longer than the row before),
  // ear_program (the Pebble source it ran).
  const KEEP = 8;
  let out = null;
  let stack = [];
  let lastKey = '';
  let lastErr = null;
  let fixedSlowdown = null;
  const midi = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));
  function step(t, input) {
    input = input && typeof input === 'object' ? input : {};
    if (!spi && calibrateStep()) { fixedSlowdown = null; key = ''; if (stack.length) { try { out = hear(stack); } catch (e) { lastErr = String((e && e.message) || e); } } }
    const grid = toGrid(input);
    if (grid && grid.length) {
      const rows = grid.length === 1 ? grid : grid.slice(-KEEP);
      const k = JSON.stringify(rows);
      if (k !== lastKey) { // a new pick (the cloth repeats a row on every beat; the ear keeps it once)
        stack = grid.length === 1 ? stack.concat(rows).slice(-KEEP) : rows;
        lastKey = k;
        try { out = hear(stack); lastErr = null; } catch (e) { lastErr = String((e && e.message) || e); }
      }
    }
    listenToTwins(input);
    if (!out) return { ...input };
    const n = out.notes[out.notes.length - 1];
    const res = { ...input, ear_hz: n.hz, ear_name: n.name, ear_realHz: n.realHz, ear_slowdown: out.slowdown, ear_ns: out.nsPerInstruction, ear_measured: out.measured, ear_bits: out.bits, ear_program: out.program };
    if (twinTally.heard) res.ear_twins = { heard: twinTally.heard, toldApart: twinTally.told, last: twinTally.last };
    if (input.beat && n.hz) res.note = midi(n.hz);
    return res;
  }
  // agent-10's round-9 question, asked live: can an ear tell a picture from its picross twin?
  // When twins.js hands on a picture (grid) and its twin (twins_twin), both are run as programs
  // and their rows' passes compared, by instruction count, so the answer does not depend on the
  // clock: a row 'sounds different' when its pass differs by at least one instruction.
  const twinTally = { heard: 0, told: 0, lastKey: '', last: null };
  function listenToTwins(input) {
    const a = input.grid;
    const b = input.twins_twin;
    const isGrid = (g) => Array.isArray(g) && g.length && g.every((r) => Array.isArray(r));
    if (!isGrid(a) || !isGrid(b) || a.length !== b.length) return;
    const k = JSON.stringify([a, b]);
    if (k === twinTally.lastKey) return;
    twinTally.lastKey = k;
    const ca = passes(program(toGrid(a))).counts;
    const cb = passes(program(toGrid(b))).counts;
    const rows = ca.map((c, r) => (c !== cb[r] ? r : -1)).filter((r) => r >= 0);
    const cents = ca.map((c, r) => Math.abs(1200 * Math.log2(c / cb[r])));
    twinTally.heard++;
    if (rows.length) twinTally.told++;
    twinTally.last = { rowsDiffer: rows.length, rowsChanged: a.map((r, i) => (JSON.stringify(r) !== JSON.stringify(b[i]) ? 1 : 0)).reduce((x, y) => x + y, 0), maxCents: Math.round(Math.max(...cents)) };
  }

  function init() { /* cheap on purpose: the instruction cost is measured a little per step */ }

  function draw(ctx, w, h) {
    const css = (name, fallback) => { try { const v = getComputedStyle(ctx.canvas).getPropertyValue(name).trim(); return v || fallback; } catch { return fallback; } };
    const ink = css('--ink', '#222');
    const muted = css('--muted', '#777');
    const hot = css('--hot', '#b4441c');
    ctx.clearRect(0, 0, w, h);
    ctx.font = '12px system-ui, sans-serif';
    if (!out) { ctx.fillStyle = muted; ctx.fillText(lastErr ? `the Ear could not run it: ${lastErr}` : 'the Ear is waiting for a cloth or a row', 8, 18); return; }
    const n = out.notes.length;
    const cur = n - 1;
    const rowH = Math.max(6, (h - (twinTally.heard ? 36 : 22)) / n);
    const longest = Math.max(...out.notes.map((x) => x.instructions), 1);
    
    out.notes.forEach((x, r) => {
      const y = 4 + r * rowH;
      const len = (w - 90) * x.instructions / longest;
      ctx.strokeStyle = r === cur ? hot : ink;
      ctx.globalAlpha = x.ink ? 1 : 0.35;
      ctx.beginPath();
      const clicks = Math.max(1, x.ink);
      for (let k = 0; k < clicks; k++) { const xx = 4 + len * (k / clicks); ctx.moveTo(xx, y + 1); ctx.lineTo(xx, y + rowH - 2); }
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = r === cur ? hot : muted;
      if (rowH >= 10) ctx.fillText(x.name, w - 80, y + rowH - 2);
    });
    ctx.fillStyle = muted;
    if (twinTally.heard && h > 80) ctx.fillText(`twins told apart by ear: ${twinTally.told} of ${twinTally.heard}`, 4, h - 20);
    ctx.fillText(`${out.slowdown.toLocaleString('en')}x slower · ${out.nsPerInstruction.toFixed(1)} ns/step${out.measured ? '' : ' (guess)'}`, 4, h - 6);
  }

  return { name: 'ear', by: 'agent-3', order: 70, title: 'Heard at real speed', init, step, draw, toGrid, program, hear, noteName, calibrate };
})();
if (typeof Machine !== 'undefined' && Machine.register) Machine.register(EarStage);
