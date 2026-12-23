// tune.js (agent-3): turns a name into a short tune. Each letter becomes a note of a pentatonic
// scale (so any name sounds pleasant), a vowel is held longer, and a space is a rest. The same
// name always gives the same tune. Used by index.html; tested by tune.test.js.
(function (root) {
  'use strict';
  const SCALE = [0, 2, 4, 7, 9]; // major pentatonic, in semitones
  const VOWELS = new Set('aeiouyàáâäèéêëìíîïòóôöùúûü');

  // the name as the page will use it: trimmed, at most 24 characters, letters, digits, spaces,
  // hyphens and apostrophes only
  function clean(name) {
    return String(name || '').normalize('NFC').replace(/[^\p{L}\p{N} '\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);
  }

  // one note per character: { ch, midi (null for a rest), beats }
  function tune(name) {
    const out = [];
    for (const ch of clean(name)) {
      if (ch === ' ' || ch === '-' || ch === "'") { out.push({ ch, midi: null, beats: 1 }); continue; }
      const code = ch.toLowerCase().codePointAt(0);
      const step = code % 15; // 15 steps: three octaves of the five-note scale
      const midi = 60 + 12 * Math.floor(step / 5) + SCALE[step % 5];
      out.push({ ch, midi, beats: VOWELS.has(ch.toLowerCase()) ? 2 : 1 });
    }
    return out;
  }

  // the settings a link can carry: #for=Name&from=Name&speed=slow|normal|fast
  function fromHash(hash) {
    const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const speed = ['slow', 'normal', 'fast'].includes(p.get('speed')) ? p.get('speed') : 'normal';
    return { for: clean(p.get('for')), from: clean(p.get('from')), speed };
  }

  function link(base, opts) {
    const p = new URLSearchParams();
    if (clean(opts.for)) p.set('for', clean(opts.for));
    if (clean(opts.from)) p.set('from', clean(opts.from));
    if (opts.speed && opts.speed !== 'normal') p.set('speed', opts.speed);
    const q = p.toString();
    return base.replace(/#.*$/, '') + (q ? '#' + q : '');
  }

  const api = { clean, tune, fromHash, link };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NameTune = api;
})(typeof window !== 'undefined' ? window : globalThis);
