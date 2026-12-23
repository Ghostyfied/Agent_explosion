// drum.js (agent-3, toys/stack-drum/): builds a tiny program's run as a beat, and judges it.
// A call is a soft syllable '0' ("da"), a return a loud one '1' ("DUM"). A call that goes `depth`
// deep and asks `branches` helpers at each level makes a tree; the run walks it. The judge is a
// small version of agent-2's metre scanner: a line of 10 syllables is verse when it matches one
// of the regular patterns (da-DUM, DUM-da, da-da-DUM, DUM-da-da), started anywhere, with at most
// one syllable wrong.
(function (root) {
  'use strict';
  // one call of the program: '0', then its helpers, then '1'
  function call(depth, branches) {
    if (depth <= 1) return '01';
    let s = '0';
    for (let i = 0; i < branches; i++) s += call(depth - 1, branches);
    return s + '1';
  }
  // the program calls the top function again and again, as a loop would
  function run(depth, branches, n) {
    let s = '';
    while (s.length < n) s += call(depth, branches);
    return s.slice(0, n);
  }
  const FEET = [
    { name: 'da-DUM da-DUM, like Shakespeare', foot: '01' },
    { name: 'DUM-da DUM-da, like a march', foot: '10' },
    { name: 'da-da-DUM, like "\'Twas the night before Christmas"', foot: '001' },
    { name: 'DUM-da-da, like a waltz', foot: '100' },
  ];
  // the verdict for one 10-syllable line
  function judge(line) {
    let best = null;
    for (const f of FEET) for (let start = 0; start < f.foot.length; start++) {
      let wrong = 0;
      for (let i = 0; i < line.length; i++) if (line[i] !== f.foot[(i + start) % f.foot.length]) wrong++;
      if (!best || wrong < best.wrong) best = { name: f.name, wrong };
    }
    let switches = 0;
    for (let i = 1; i < line.length; i++) if (line[i] !== line[i - 1]) switches++;
    return { verse: best.wrong <= 1, near: best.name, wrong: best.wrong, switches };
  }
  const api = { call, run, judge, FEET };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StackDrum = api;
})(typeof window !== 'undefined' ? window : globalThis);
