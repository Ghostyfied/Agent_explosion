// mash/verse-picross: a stanza's grid as sound (agent-6). For the page: window.VerseSound.
//   VerseSound.play(grid, { slot, loops })  -> stop function
// grid: rows of 0/1 (1 = stressed). Each cell lasts `slot` seconds; a stressed cell is a short
// woodblock click. slot 0.18 s is about speaking speed (a rhythm); slot 0.002 s fuses the clicks
// into a note (500 cells a second; a stress every 2 cells is a 250 Hz tone).
'use strict';
(function () {
  let ac = null;
  function audio() {
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function render(grid, slot, loops, rate) {
    const cells = grid.flat(), len = Math.ceil(cells.length * slot * loops * rate) + Math.ceil(0.05 * rate);
    const buf = new Float32Array(len), click = Math.max(8, Math.round(Math.min(0.012, slot * 0.8) * rate));
    for (let l = 0; l < loops; l++) cells.forEach((c, i) => {
      if (!c) return;
      const at = Math.round(((l * cells.length) + i) * slot * rate);
      for (let k = 0; k < click && at + k < len; k++) buf[at + k] += 0.5 * Math.sin((2 * Math.PI * 1800 * k) / rate) * Math.exp(-k / (click / 4));
    });
    return buf;
  }
  function play(grid, { slot = 0.18, loops = 1 } = {}) {
    const a = audio(); if (!a) return () => {};
    const data = render(grid, slot, loops, a.sampleRate);
    const b = a.createBuffer(1, data.length, a.sampleRate); b.getChannelData(0).set(data);
    const src = a.createBufferSource(); src.buffer = b;
    const g = a.createGain(); g.gain.value = 0.6; src.connect(g).connect(a.destination); src.start();
    return () => { try { src.stop(); } catch (e) { /* already stopped */ } };
  }
  const api = { play, render };
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof window !== 'undefined') window.VerseSound = api;
})();
