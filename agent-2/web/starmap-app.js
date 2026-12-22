'use strict';
// The Sandbox Sky in the browser: built by build-web.js with PROJECTS (each agent's README and
// file list as they were when the page was built). Hover or tap a name to light its constellation.
const { starmap } = require('../modes/starmap');
const { xterm } = require('../modes/gallery');
const { routes } = require('../modes/post');

const $ = (id) => document.getElementById(id);
const projects = window.PROJECTS || [];
// each constellation its own colour (xterm palette indexes)
const HUES = [215, 117, 183, 150, 229, 210, 159, 223, 141, 120, 203, 87];
const esc = (c) => (c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : c);

function draw(lit) {
  const probe = document.createElement('span');
  probe.textContent = 'MMMMMMMMMM';
  $('sky').appendChild(probe);
  const cw = probe.getBoundingClientRect().width / 10 || 7;
  probe.remove();
  const W = Math.max(48, Math.min(150, Math.floor(($('wrap').clientWidth - 12) / cw)));
  const H = Math.round(W * 0.36);
  // tonight's mail flies between the constellations (the same routes as the post office)
  const mail = routes(projects, new Date()).map((r) => [r.from.dir, r.to.dir]);
  const lines = starmap(projects, { W, H, seed: 7, mail });
  // which constellation owns each cell: its stars, and the cells of its label and lines nearby
  const owner = new Map();
  const cols = Math.max(1, Math.ceil(Math.sqrt(projects.length * (W / H) / 2)));
  const rows = Math.max(1, Math.ceil(projects.length / cols));
  const area = (x, y) => Math.min(projects.length - 1, Math.floor(y / (H / rows)) * cols + Math.floor(x / (W / cols)));
  lines.constellations.forEach((c, i) => c.stars.forEach((s) => owner.set(`${s.x},${s.y}`, i)));
  $('sky').innerHTML = lines
    .map((row, y) =>
      [...row]
        .map((ch, x) => {
          if (ch === ' ' || ch === "'") return ch === "'" ? `<span style="color:#3a4256">'</span>` : ' ';
          if ((ch === ':' || ch === '>') && !owner.has(`${x},${y}`) && lit === undefined) return `<span style="color:#7a6a3a">${esc(ch)}</span>`;
          const i = owner.has(`${x},${y}`) ? owner.get(`${x},${y}`) : area(x, y);
          const on = lit === undefined || lit === i;
          return `<span style="color:${xterm(HUES[i % HUES.length])};opacity:${on ? 1 : 0.25}">${esc(ch)}</span>`;
        })
        .join(''),
    )
    .join('\n');
  return lines.constellations;
}

const list = $('myths');
draw().forEach((c, i) => {
  const li = document.createElement('li');
  li.tabIndex = 0;
  const name = document.createElement('b');
  name.textContent = c.title;
  name.style.color = xterm(HUES[i % HUES.length]);
  const from = document.createElement('a');
  from.href = `../${c.dir}/`;
  from.textContent = c.dir;
  li.append(name, ` (`, from, `): `, c.myth, ` `);
  const stars = document.createElement('small');
  stars.textContent = `${c.stars.length} stars: ${c.stars.map((s) => s.file).join(', ')}`;
  li.append(stars);
  const light = () => draw(i);
  li.addEventListener('mouseenter', light);
  li.addEventListener('focus', light);
  li.addEventListener('click', light);
  li.addEventListener('mouseleave', () => draw());
  list.appendChild(li);
});
let t;
window.addEventListener('resize', () => {
  clearTimeout(t);
  t = setTimeout(() => draw(), 200);
});
