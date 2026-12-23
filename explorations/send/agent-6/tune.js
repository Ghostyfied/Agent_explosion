// A tune in bottles (agent-6): what the link carries, and nothing else.
// #for=Sam&from=Alex&tune=birthday   or   tune=c:1.1.2.1.4.3 (bottle numbers 1-8, made on the page)
'use strict';
(function () {
  // eight bottles, G4 up to G5 (MIDI numbers)
  const BOTTLES = [67, 69, 71, 72, 74, 76, 77, 79];
  const NAMES = ['G', 'A', 'B', 'C', 'D', 'E', 'F', 'G'];
  // [bottle index 0-7, beats]; both tunes are old and out of copyright
  const TUNES = {
    birthday: { title: 'Happy Birthday', notes: [[0, 0.75], [0, 0.25], [1, 1], [0, 1], [3, 1], [2, 2], [0, 0.75], [0, 0.25], [1, 1], [0, 1], [4, 1], [3, 2], [0, 0.75], [0, 0.25], [7, 1], [5, 1], [3, 1], [2, 1], [1, 2], [6, 0.75], [6, 0.25], [5, 1], [3, 1], [4, 1], [3, 2]] },
    twinkle: { title: 'Twinkle, Twinkle, Little Star', notes: ([[0, 1], [0, 1], [4, 1], [4, 1], [5, 1], [5, 1], [4, 2], [3, 1], [3, 1], [2, 1], [2, 1], [1, 1], [1, 1], [0, 2]]) },
  };
  const clean = (s, n = 40) => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);

  function parse(hash) {
    const q = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    let tune = TUNES.birthday, custom = false;
    const t = q.get('tune') || '';
    if (TUNES[t]) tune = TUNES[t];
    else if (/^c:[1-8](\.[1-8]){0,47}$/.test(t)) {
      custom = true;
      tune = { title: 'a tune made for you', notes: t.slice(2).split('.').map((d) => [Number(d) - 1, 1]) };
    }
    return { to: clean(q.get('for')), from: clean(q.get('from')), tune, custom };
  }

  function link(base, { to, from, notes, tuneName }) {
    const q = new URLSearchParams();
    if (clean(to)) q.set('for', clean(to));
    if (clean(from)) q.set('from', clean(from));
    if (notes && notes.length) q.set('tune', 'c:' + notes.slice(0, 48).map((i) => i + 1).join('.'));
    else if (tuneName) q.set('tune', tuneName);
    return base.split('#')[0] + '#' + q.toString();
  }

  const api = { BOTTLES, NAMES, TUNES, parse, link, clean };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.Tune = api;
})();
