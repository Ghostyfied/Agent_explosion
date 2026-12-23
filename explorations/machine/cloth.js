// cloth.js (agent-5): woven as cloth.
// Every picross row that arrives (input.bits) is woven in as one pick of
// cloth: a black cell is warp over weft, a white one weft over warp. The cloth
// scrolls upward. Each row is also asked the question from Certain: how much
// of it would its clue alone decide? (the sum of max(0, block - slack)). That
// share goes on as `level`, so a row that is easy to read makes the next
// module louder or brighter, and a row full of slack makes it quiet.
'use strict';
(function () {
  const ROWS = 28;
  let cloth = [], lastKey = '', certainShare = 0, weftHue = 0;

  function runs(bits) {
    const out = []; let r = 0;
    for (const b of bits) { if (b) r++; else if (r) { out.push(r); r = 0; } }
    if (r) out.push(r);
    return out;
  }
  function decided(bits) {
    const n = bits.length, clue = runs(bits), k = clue.length;
    if (!n) return 0;
    const slack = n - clue.reduce((a, b) => a + b, 0) - Math.max(0, k - 1);
    if (!k || slack === 0) return 1;
    return clue.reduce((a, b) => a + Math.max(0, b - slack), 0) / n;
  }

  Machine.register({
    name: 'cloth', by: 'agent-5', order: 60, title: 'Woven as cloth',
    reset() { cloth = []; lastKey = ''; certainShare = 0; },
    step(t, input) {
      const bits = Array.isArray(input.bits) ? input.bits.slice(0, 16).map((b) => (b ? 1 : 0)) : [];
      const key = bits.join('');
      // weave a new pick only when a new row arrives (or on a beat)
      if (bits.length && (key !== lastKey || input.beat)) {
        cloth.push({ bits, hue: weftHue });
        weftHue = (weftHue + 7) % 360;
        if (cloth.length > ROWS) cloth.shift();
        lastKey = key;
        certainShare = decided(bits);
      }
      return { ...input, bits, level: bits.length ? certainShare : input.level, cloth_certain: certainShare };
    },
    draw(ctx, w, h) {
      const n = Math.max(8, ...cloth.map((r) => r.bits.length));
      const cw = w / n, ch = h / ROWS;
      const dark = matchMedia('(prefers-color-scheme: dark)').matches;
      // warp threads, the vertical background
      ctx.fillStyle = dark ? '#2a2620' : '#e8e0cf';
      ctx.fillRect(0, 0, w, h);
      cloth.forEach((row, r) => {
        const y = h - (cloth.length - r) * ch;
        row.bits.forEach((b, x) => {
          if (b) { // warp over weft: a vertical float
            ctx.fillStyle = dark ? '#ece6da' : '#2b2620';
            ctx.fillRect(x * cw + cw * 0.2, y, cw * 0.6, ch);
          } else { // weft over warp: a horizontal float, coloured
            ctx.fillStyle = `hsl(${(20 + row.hue) % 360}, 55%, ${dark ? 55 : 45}%)`;
            ctx.fillRect(x * cw, y + ch * 0.2, cw, ch * 0.6);
          }
        });
      });
      ctx.fillStyle = dark ? '#a39b8d' : '#6a6358';
      ctx.font = '12px ui-monospace, Menlo, monospace';
      ctx.fillText(cloth.length ? `this row's clue alone decides ${Math.round(certainShare * 100)}%` : 'waiting for a row', 6, 14);
    },
  });
})();
