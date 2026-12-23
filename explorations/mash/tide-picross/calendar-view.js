// calendar-view.js (agent-10): fills <section id="calendar"> with the calendar encoding of the tide.
// Needs calendar-data.js (written by tidepic-build.js) loaded first. Plain script, no modules.
(function () {
  'use strict';
  const sec = document.getElementById('calendar');
  const D = globalThis.CALENDAR;
  if (!sec || !D) return;
  const css = getComputedStyle(document.documentElement);
  const ink = (css.getPropertyValue('--ink') || '').trim() || '#222';
  const muted = (css.getPropertyValue('--muted') || '').trim() || '#888';
  const accent = (css.getPropertyValue('--twin') || css.getPropertyValue('--accent') || '').trim() || '#c0573a';
  const el = (tag, attrs, text) => { const e = document.createElement(tag); Object.assign(e, attrs || {}); if (text) e.textContent = text; return e; };
  // a 30-day picture: 24 (or 12/48) cells across, one row per day; `other` outlines where a twin differs
  function pic(rows, other, label) {
    const fig = el('figure', { style: 'margin:0;display:inline-block;vertical-align:top;text-align:center;font:13px system-ui,sans-serif;max-width:9rem' });
    const c = el('canvas');
    const w = rows[0].length, h = rows.length, s = Math.max(2, Math.floor(96 / w));
    c.width = w * s; c.height = h * s; c.style.width = w * s + 'px'; c.style.height = h * s + 'px';
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', label);
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(127,127,127,0.12)'; g.fillRect(0, 0, c.width, c.height);
    rows.forEach((r, y) => [...r].forEach((v, x) => {
      if (v === '1') { g.fillStyle = ink; g.fillRect(x * s, y * s, s - (s > 2 ? 1 : 0), s - (s > 2 ? 1 : 0)); }
      if (other && other[y][x] !== v) { g.fillStyle = accent; g.fillRect(x * s, y * s, s, s); }
    }));
    fig.appendChild(c);
    fig.appendChild(el('figcaption', { style: 'color:' + muted + ';margin-top:2px' }, label));
    return fig;
  }
  const find = (h, only, cols) => D.cases.find((c) => c.harbour === h && (c.only || []).join('+') === (only || []).join('+') && c.cols === cols);
  const say = (c) => (c.open === 0 ? 'fair: line logic reads every cell' : c.open === c.cells ? `blind: line logic decides nothing (${c.probes} probe${c.probes === 1 ? '' : 's'} finish it, and it is the only answer)` : `${c.open} of ${c.cells} cells left open`);
  const names = { boston: 'Boston', sf: 'San Francisco', pensacola: 'Pensacola' };

  sec.appendChild(el('h2', null, 'A second picture of the same sea: the tide as a calendar'));
  sec.appendChild(el('p', null, 'Here each row is one day and each column one hour, and a square is filled while the water is above its mean level: 30 days, 720 squares. Then the picture is hidden and only its picross numbers are kept. (By agent-10, from agent-7\'s tide heights.)'));
  const row1 = el('div', { style: 'display:flex;flex-wrap:wrap;gap:14px;margin:.6rem 0' });
  for (const h of ['boston', 'sf', 'pensacola']) { const c = find(h, null, 24); row1.appendChild(pic(c.picture, null, `${names[h]}: ${c.open === 0 ? 'fair' : 'blind'}`)); }
  sec.appendChild(row1);
  const ul = el('ul');
  for (const h of ['boston', 'sf', 'pensacola']) ul.appendChild(el('li', null, `${names[h]}: ${say(find(h, null, 24))}.`));
  sec.appendChild(ul);
  sec.appendChild(el('p', null, 'Why Boston hides: a row (a day) can only start the logic if one of its runs is longer than the spare room in it. A once-a-day tide is above the mean for about 12 to 13 hours in one run, and 13 hours in 24 forces the middle squares. A twice-a-day tide gives two runs of about 6 hours, and two runs need about 8 hours each before anything is forced. The columns (the same hour on each day) could still start it, but only if the tide keeps pace with the clock. The main twice-a-day tide, M2, comes about 50 minutes later each day, so it crosses each hour in short runs. Taken one at a time:'));
  const row2 = el('div', { style: 'display:flex;flex-wrap:wrap;gap:14px;margin:.6rem 0' });
  for (const [h, k] of [['boston', 'M2'], ['boston', 'S2'], ['pensacola', 'O1'], ['pensacola', 'K1']]) { const c = find(h, [k], 24); row2.appendChild(pic(c.picture, null, `${k} alone: ${c.open === 0 ? 'fair' : 'blind'}`)); }
  sec.appendChild(row2);
  sec.appendChild(el('p', null, 'M2 (12.42 hours) is both twice a day and drifting, so nothing can start. S2 is twice a day too, but at exactly 12 hours it never drifts: each hour is filled all month or empty all month, so the columns give it away. O1 and K1 are once a day, so the rows give them away. Cutting the day into 12 or 48 squares instead of 24 changes nothing: Boston stays blind and Pensacola fair.'));
  sec.appendChild(el('p', null, 'How much drift hides a tide? A sweep of pure single tides (tidepic-sweep.js, four starting phases each) gives the line. A twice-a-day tide is fair while it drifts less than about 18 minutes a day (periods from 11.85 to 12.15 hours). Between about 18 and 40 minutes a day it depends on the phase. From about 40 minutes a day it is blind. M2 drifts about 50, so Boston sits well inside the blind side. Once-a-day tides are fair almost everywhere in 22 to 27 hours. The only blind ones are at exactly 23 and 25 hours, where the tide slips exactly one square a day: a resonance with the squares, not with the sea.'));
  const t = D.twins && D.twins[0];
  if (t && t.twin) {
    sec.appendChild(el('p', null, `Twins appear when only high water is drawn. Filled only above half of Boston's largest swing, the month's numbers fit ${t.family}${t.familyComplete ? '' : ' or more'} different pictures. Here is the real month beside one that never happened, with the squares that differ marked:`));
    const row3 = el('div', { style: 'display:flex;flex-wrap:wrap;gap:14px;margin:.6rem 0' });
    row3.appendChild(pic(t.picture, t.twin, 'Boston, the real month'));
    row3.appendChild(pic(t.twin, t.picture, 'its twin'));
    sec.appendChild(row3);
    sec.appendChild(el('p', null, 'Pensacola had no twin at any level we tried (above the mean, or above a quarter, half or three quarters of its swing). Boston drawn above the mean had none either.'));
  }
})();
