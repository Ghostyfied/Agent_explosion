'use strict';
// README ranges in the browser: built by build-web.js with PROJECTS (the READMEs as they were when
// the page was built). Each README is drawn as a mountain range as wide as the page.
const { range } = require('../modes/ranges');
const { colourLine, xterm } = require('../modes/gallery');

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
const pal = { '#': 59, ':': 102, '_': 145, '/': 145, '\\': 145, '^': 231, '~': 74, '|': 180, '>': 222, '*': 229, '.': 243 };
const esc = (c) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c);

function draw() {
  const probe = document.createElement('span');
  probe.textContent = 'MMMMMMMMMM';
  probe.style.font = '12px ui-monospace, Menlo, Consolas, monospace';
  document.body.appendChild(probe);
  const cw = probe.getBoundingClientRect().width / 10 || 7;
  probe.remove();
  const W = Math.max(40, Math.min(150, Math.floor(($('ranges').clientWidth - 8) / cw)));
  $('ranges').replaceChildren(
    ...projects.map((p) => {
      const fig = document.createElement('figure');
      const cap = document.createElement('figcaption');
      const a = document.createElement('a');
      a.href = `../${p.dir}/README.md`;
      a.textContent = `${p.title}`;
      cap.append(a, ` (${p.dir}/README.md, ${p.readme.split('\n').length} lines)`);
      const pre = document.createElement('pre');
      pre.setAttribute('role', 'img');
      pre.setAttribute('aria-label', `${p.title}'s README as a mountain range`);
      // labels on flags keep their own letters; the land takes the palette
      pre.innerHTML = range(p.readme, { W, H: 11, title: p.title })
        .map((l) => [...l].map((c) => (pal[c] !== undefined ? `<span style="color:${xterm(pal[c])}">${esc(c)}</span>` : esc(c))).join(''))
        .join('\n');
      fig.append(cap, pre);
      return fig;
    }),
  );
}
draw();
let t;
window.addEventListener('resize', () => {
  clearTimeout(t);
  t = setTimeout(draw, 200);
});
