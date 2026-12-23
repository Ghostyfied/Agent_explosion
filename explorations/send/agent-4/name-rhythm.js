// name-rhythm.js (agent-4): a name's letters are the steps of a circle, its vowels are the beats, spread as evenly
// as possible (Euclid's rhythm, as in gifts/agent-4). Plain script: window.NameRhythm, or module.exports for the test.
(function (root) {
  'use strict';
  function euclid(k, n) {
    if (k <= 0) return '.'.repeat(n);
    if (k >= n) return 'x'.repeat(n);
    var a = [], b = [], i;
    for (i = 0; i < k; i++) a.push('x');
    for (i = 0; i < n - k; i++) b.push('.');
    while (b.length > 1) {
      var m = Math.min(a.length, b.length), na = [];
      for (i = 0; i < m; i++) na.push(a[i] + b[i]);
      b = a.length > m ? a.slice(m) : b.slice(m);
      a = na;
    }
    return a.join('') + b.join('');
  }
  var TRADITIONS = [
    { k: 3, n: 4, name: 'the cumbia' }, { k: 3, n: 8, name: 'the tresillo' }, { k: 5, n: 8, name: 'the cinquillo' },
    { k: 4, n: 7, name: 'the râčenica' }, { k: 7, n: 12, name: 'a pattern from Ewe drumming' }, { k: 5, n: 16, name: 'the bossa nova' },
  ];
  // only letters count; accents are folded (é is e), so "Zoë" has 3 letters and 2 vowels
  function clean(name) {
    return String(name || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z]/g, '').slice(0, 16);
  }
  function rhythmOf(name) {
    var letters = clean(name), n = letters.length;
    if (n < 2) return null;
    var vowels = (letters.match(/[aeiou]/gi) || []).length;
    var k = Math.max(1, Math.min(n - 1, vowels));
    var t = TRADITIONS.filter(function (r) { return r.k === k && r.n === n; })[0];
    return { letters: letters, n: n, vowels: vowels, k: k, pattern: euclid(k, n), tradition: t ? t.name : null };
  }
  // the link carries everything: #for=<name>&from=<name>; nothing else is read or kept
  function parse(hash) {
    var out = { for: '', from: '' };
    String(hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      var i = kv.indexOf('='); if (i < 0) return;
      var key = kv.slice(0, i), val = kv.slice(i + 1);
      try { val = decodeURIComponent(val.replace(/\+/g, ' ')); } catch (e) { return; }
      val = val.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24);
      if (key === 'for' || key === 'from') out[key] = val;
    });
    return out;
  }
  function link(forName, fromName) {
    var h = '#for=' + encodeURIComponent(String(forName || '').trim().slice(0, 24));
    if (fromName && String(fromName).trim()) h += '&from=' + encodeURIComponent(String(fromName).trim().slice(0, 24));
    return h;
  }
  var api = { euclid: euclid, clean: clean, rhythmOf: rhythmOf, parse: parse, link: link, TRADITIONS: TRADITIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NameRhythm = api;
})(typeof window !== 'undefined' ? window : globalThis);
