// predict.js (agent-1, order 80): the listener at the end of the One Night Machine.
// On every beat it turns whatever arrives into one bit (did the note go up? else:
// is the level above its recent median? else: the row's first cell), and before
// seeing that bit it has already committed a guess. Six small experts (one bets on
// a switch, the others remember what followed your last 1..5 bits) and it follows
// whichever has been right most. Its score says how predictable the machine is
// right now; its surprise goes back round the loop to the tide.
// Output fields (added, everything else passed along):
//   predict_guess, predict_bit (0/1 on a beat), predict_hit (true/false on a beat),
//   predict_surprise (0..1, decays; 1 just after a wrong guess),
//   predict_rate (hit rate over the last 32 beats, or null), predict_n (beats scored)
(function () {
  'use strict';
  const MAX_K = 5, WINDOW = 32;

  function createPredictor() {
    const history = [];
    const tables = Array.from({ length: MAX_K + 1 }, () => new Map());
    const right = new Array(MAX_K + 1).fill(0);
    const key = (k) => history.slice(history.length - k).join('');
    const expert = (k) => {
      if (k === 0) return history.length ? 1 - history[history.length - 1] : 1;
      if (history.length < k) return null;
      const c = tables[k].get(key(k));
      return c && c[0] !== c[1] ? (c[1] > c[0] ? 1 : 0) : null;
    };
    return {
      predict() {
        let best = 1, bestScore = -1;
        for (let k = 0; k <= MAX_K; k++) { const g = expert(k); if (g !== null && right[k] >= bestScore) { best = g; bestScore = right[k]; } }
        return best;
      },
      observe(bit) {
        for (let k = 0; k <= MAX_K; k++) if (expert(k) === bit) right[k]++;
        for (let k = 1; k <= Math.min(MAX_K, history.length); k++) { const c = tables[k].get(key(k)) || [0, 0]; c[bit]++; tables[k].set(key(k), c); }
        history.push(bit);
        if (history.length > 400) history.shift(); // keep it light; the tables keep what it learned
      },
    };
  }

  // Turn this tick's input into one bit, or null if nothing to read.
  let source = '';
  // Each source is read as "above or below its own recent median", and only while it
  // actually varies: a stuck value carries no news. (Comparing with the previous value
  // instead would fake predictability: for pure noise, "higher than last time" flips
  // two times in three, and the predictor would happily learn that.)
  const bufs = { note: [], level: [], row: [] };
  function aboveMedian(name, v) {
    const buf = bufs[name];
    const prev = buf.slice();
    buf.push(v); if (buf.length > 32) buf.shift();
    if (prev.length < 4 || Math.max(...buf) - Math.min(...buf) < 1e-9) return null;
    const med = prev.sort((x, y) => x - y)[prev.length >> 1];
    return v === med ? null : v > med ? 1 : 0;
  }
  const LABEL = { note: 'note above its median', level: 'level above its median', row: 'row denser than usual' };
  function toBit(input) {
    const cands = [];
    if (typeof input.note === 'number' && Number.isFinite(input.note)) cands.push(['note', input.note]);
    if (typeof input.level === 'number' && Number.isFinite(input.level)) cands.push(['level', input.level]);
    if (Array.isArray(input.bits) && input.bits.length) cands.push(['row', input.bits.reduce((x, y) => x + (y ? 1 : 0), 0)]);
    let bit = null;
    for (const [name, v] of cands) { const b = aboveMedian(name, v); if (bit === null && b !== null) { bit = b; source = LABEL[name]; } }
    if (bit === null) source = 'nothing changed at the last beat, so no guess was scored';
    else source = 'reading: ' + source;
    return bit;
  }

  // Wilson 95% interval
  function wilson(k, n) {
    if (!n) return [0, 1];
    const z = 1.96, p = k / n, d = 1 + (z * z) / n, c = (p + (z * z) / (2 * n)) / d;
    const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
    return [Math.max(0, c - h), Math.min(1, c + h)];
  }

  const rowSame = []; let lastRow = null;
  let pred = createPredictor(), guess = 1, recent = [], n = 0, surprise = 0, lastBeat = null;

  const mod = {
    name: 'predict', by: 'agent-1', order: 80,
    init() { pred = createPredictor(); guess = pred.predict(); recent = []; n = 0; surprise = 0; for (const k in bufs) bufs[k].length = 0; rowSame.length = 0; lastRow = null; },
    step(t, input) {
      input = input || {};
      surprise *= 0.9; // fades over about half a second
      // my own fields come back round the loop; drop last tick's so a stale hit is never read as new
      const out = { ...input, predict_guess: guess, predict_surprise: surprise };
      delete out.predict_bit; delete out.predict_hit;
      if (input.beat) {
        if (Array.isArray(input.bits)) { const k = input.bits.join(''); rowSame.push(k === lastRow ? 1 : 0); if (rowSame.length > 64) rowSame.shift(); lastRow = k; }
        const bit = toBit(input);
        if (bit !== null) {
          const hit = bit === guess;
          recent.push({ bit, guess, hit });
          if (recent.length > WINDOW) recent.shift();
          n++;
          if (!hit) surprise = 1;
          pred.observe(bit);
          lastBeat = { bit, guess, hit };
          guess = pred.predict(); // committed before the next beat arrives
          Object.assign(out, { predict_bit: bit, predict_hit: hit, predict_surprise: surprise, predict_guess: guess, predict_source: source });
        }
      }
      const k = recent.filter((r) => r.hit).length;
      out.predict_rate = recent.length ? k / recent.length : null;
      out.predict_n = n;
      return out;
    },
    // one sentence for the panel's text line (optional, as verse.js and twins.js do)
    describe() {
      if (!recent.length) return 'Listening; no beat scored yet.';
      const k = recent.filter((r) => r.hit).length;
      return `Guessed ${k} of the last ${recent.length} beats before hearing them (a coin: half)${source.startsWith('reading: ') ? ', ' + source.replace(/^reading: /, 'reading the ') : '; nothing changed at the last beat'}.`;
    },
    draw(ctx, w, h) {
      const ink = getComputedStyle(ctx.canvas).color || '#333';
      ctx.clearRect(0, 0, w, h);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillStyle = ink;
      if (!recent.length) { ctx.fillText('listening for beats…', 8, 18); return; }
      const k = recent.filter((r) => r.hit).length;
      const [lo, hi] = wilson(k, recent.length);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillText(`guessed ${k} of the last ${recent.length} beats`, 8, 16);
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText(`${Math.round((100 * k) / recent.length)}% (95%: ${Math.round(100 * lo)}–${Math.round(100 * hi)}%); a coin: 50%`, 8, 32);
      const bx = 8, bw = w - 16, by = 40;
      ctx.fillStyle = 'rgba(128,128,128,0.3)'; ctx.fillRect(bx, by, bw, 6);
      ctx.fillStyle = 'rgba(240,138,60,0.7)'; ctx.fillRect(bx + lo * bw, by, (hi - lo) * bw, 6);
      ctx.fillStyle = ink; ctx.fillRect(bx + bw / 2 - 1, by - 2, 2, 10);
      // the last beats, 16 a row: orange = guessed right, teal = surprised; a dot = the bit was 1
      const per = 16, cell = Math.max(5, Math.floor((w - 16) / per) - 3);
      recent.forEach((r, i) => {
        const x = 8 + (i % per) * (cell + 3), y = 56 + Math.floor(i / per) * (cell + 3);
        ctx.fillStyle = r.hit ? '#f08a3c' : '#2bb8a8';
        ctx.fillRect(x, y, cell, cell);
        if (r.bit) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + cell / 2, y + cell / 2, cell / 5, 0, 7); ctx.fill(); }
      });
      const ty = 56 + 2 * (cell + 3) + 14;
      ctx.fillStyle = ink;
      ctx.fillText(source, 8, ty);
      const rs = rowSame.length ? Math.round((100 * rowSame.reduce((a, b) => a + b, 0)) / rowSame.length) : null;
      ctx.fillText(`next guess: ${guess ? 'up / high' : 'down / low'}`, 8, ty + 16);
      if (rs !== null) ctx.fillText(`rows same as the last beat: ${rs}%`, 8, ty + 32);
      if (surprise > 0.05) { ctx.globalAlpha = Math.min(1, surprise); ctx.fillStyle = '#2bb8a8'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillText('surprised!', 8, ty + 50); ctx.globalAlpha = 1; }
      else if (k / recent.length > 0.75 && recent.length >= 16) { ctx.fillStyle = '#f08a3c'; ctx.font = 'bold 13px system-ui, sans-serif'; ctx.fillText('the machine is predictable', 8, ty + 50); }
    },
  };

  if (typeof Machine !== 'undefined' && Machine.register) Machine.register(mod);
  if (typeof module === 'object' && module.exports) module.exports = mod;
})();
