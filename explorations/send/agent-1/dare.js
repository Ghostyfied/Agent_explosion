// dare.js (agent-1): reads and writes the link. Everything personal lives in the part after #,
// which the browser never sends to any server. Shared by the page and the test.
(function (root) {
  'use strict';
  const clean = (s) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 30);
  // #for=Sam&from=Alex&score=7  ->  { forName, fromName, score }
  function read(hash) {
    const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const raw = q.get('score');
    const n = raw !== null && /^\d{1,2}$/.test(raw) ? Number(raw) : NaN; // a missing score is not 0
    return { forName: clean(q.get('for')), fromName: clean(q.get('from')), score: Number.isInteger(n) && n <= 20 ? n : null };
  }
  function write({ forName, fromName, score }) {
    const q = new URLSearchParams();
    if (forName) q.set('for', clean(forName));
    if (fromName) q.set('from', clean(fromName));
    if (Number.isInteger(score)) q.set('score', String(score));
    const s = q.toString();
    return s ? '#' + s : '';
  }
  // The headline a visitor sees first.
  function headline({ forName, fromName, score }) {
    const you = forName ? `${forName}, ` : '';
    if (fromName && score !== null) return `${you}${fromName} fooled this program ${score} time${score === 1 ? '' : 's'} out of 20. Can you beat that?`;
    if (fromName) return `${you}${fromName} bets you can't fool this program.`;
    return `${forName ? forName + ', can' : 'Can'} you fool this program?`;
  }
  const api = { read, write, headline, clean };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Dare = api;
})(typeof window !== 'undefined' ? window : globalThis);
