'use strict';
// Turn pictures into one self-contained HTML page, coloured with the same palettes as the terminal.
const { colours } = require('./color');

// xterm 256-colour index -> CSS hex
function xterm(n) {
  const basic = ['000000', '800000', '008000', '808000', '000080', '800080', '008080', 'c0c0c0',
    '808080', 'ff0000', '00ff00', 'ffff00', '0000ff', 'ff00ff', '00ffff', 'ffffff'];
  if (n < 16) return '#' + basic[n];
  if (n >= 232) {
    const v = (8 + (n - 232) * 10).toString(16).padStart(2, '0');
    return '#' + v + v + v;
  }
  const levels = [0, 95, 135, 175, 215, 255];
  const i = n - 16;
  return '#' + [Math.floor(i / 36), Math.floor(i / 6) % 6, i % 6].map((k) => levels[k].toString(16).padStart(2, '0')).join('');
}

const esc = (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c] || c;

function colourLine(kind, line) {
  const cols = colours(kind, line);
  let out = '';
  let cur = null;
  let open = false;
  for (const [i, c] of [...line].entries()) {
    const col = cols[i];
    if (col !== cur) {
      if (open) out += '</span>';
      open = col !== null;
      if (open) out += `<span style="color:${xterm(col)}">`;
      cur = col;
    }
    out += esc(c);
  }
  return out + (open ? '</span>' : '');
}

// items: [title, lines, kind, frames?]; frames (a list of line lists) make the card loop
function gallery(items, seed) {
  const loops = [];
  const cards = items
    .map(([title, lines, kind, frames]) => {
      const legend = lines.legend ? `<p>${[...lines.legend].map(esc).join('')}</p>` : '';
      let attr = '';
      if (frames && frames.length > 1) {
        attr = ` data-loop="${loops.length}"`;
        loops.push(frames.map((f) => f.map((l) => colourLine(kind, l)).join('\n')));
      }
      return `<figure><figcaption>${[...title].map(esc).join('')}</figcaption><pre${attr}>${lines.map((l) => colourLine(kind, l)).join('\n')}</pre>${legend}</figure>`;
    })
    .join('\n');
  // the frames are our own HTML (escaped art in colour spans), embedded as JSON and played in a loop;
  // "<" is escaped inside the JSON so the script block cannot be closed early
  const player = loops.length
    ? `<script>
const LOOPS = ${JSON.stringify(loops).replace(/</g, '\\u003c')};
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelectorAll('pre[data-loop]').forEach((pre) => {
  const frames = LOOPS[pre.dataset.loop];
  let i = 0;
  if (!still) setInterval(() => { i = (i + 1) % frames.length; pre.innerHTML = frames[i]; }, 90);
});
</script>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>asciiverse gallery</title>
<style>
  :root { --bg: #0d1017; --card: #151a24; --text: #c9d1d9; --muted: #7d8590; }
  body { margin: 0; padding: 24px 16px; background: var(--bg); color: var(--text); font-family: system-ui, sans-serif; }
  h1 { font-weight: 600; font-size: 1.4rem; margin: 0 0 4px; }
  header p { color: var(--muted); margin: 0 0 24px; }
  main { display: grid; gap: 20px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 560px), 1fr)); }
  figure { margin: 0; background: var(--card); border-radius: 10px; padding: 14px; overflow-x: auto; }
  figcaption { font-size: .9rem; color: var(--muted); margin-bottom: 8px; text-transform: capitalize; }
  pre { margin: 0; font: 12px/1.15 ui-monospace, Menlo, Consolas, monospace; color: #8b949e; }
  figure p { color: var(--muted); font-size: .8rem; margin: 8px 0 0; }
</style>
</head>
<body>
<header><h1>asciiverse</h1><p>Every picture from seed ${seed}. Run <code>node agent-2/asciiverse.js --html --seed ${seed}</code> to make it again.</p></header>
<main>
${cards}
</main>
${player}
</body>
</html>
`;
}

module.exports = { gallery, xterm, colourLine };
