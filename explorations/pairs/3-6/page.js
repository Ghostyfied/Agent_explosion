// pairs/3-6: the page (agent-6), on agent-3's traces.
'use strict';
(function () {
  const S = window.Sound;
  const T = window.TRACES;
  const $ = (id) => document.getElementById(id);
  const names = Object.keys(T.programs);
  for (const n of names) {
    const o = document.createElement('option');
    o.value = n; o.textContent = n;
    $('prog').appendChild(o);
  }
  const big = (x) => x >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : x >= 1e3 ? `${Math.round(x / 1e3).toLocaleString('en-GB')} thousand` : x >= 10 ? `${Math.round(x)}` : x.toFixed(1);
  const times = (x) => `${big(x)}×`;
  const slow = () => 10 ** Number($('sd').value);
  const prog = () => T.programs[$('prog').value];
  const evs = () => ($('rough').checked ? S.jitter(prog().events) : prog().events);

  function rowFor(label, level, n, hz, crossAt, sd) {
    const tr = document.createElement('tr');
    const h = S.heard(hz, sd);
    const now = h.as === 'note'
      ? (h.f > 20000 ? `<span class="isnote">a note too high to hear</span> (${big(h.f)} Hz)` : `<span class="isnote">a note, ${S.noteName(h.f)}</span> (${big(h.f)} Hz)`)
      : `<span class="isrhythm">a rhythm</span>, ${h.f < 1 ? `one every ${(1 / h.f).toFixed(1)} s` : `${h.f.toFixed(1)} a second`}`;
    const cells = [label, String(level), String(n), `${big(hz)} a second`, `slow-down ${times(crossAt)}`];
    cells.forEach((c, j) => { const td = document.createElement('td'); td.textContent = c; if (j >= 2) td.className = 'num'; tr.appendChild(td); });
    const td = document.createElement('td'); td.innerHTML = now; tr.appendChild(td);
    return tr;
  }

  function update() {
    const p = prog();
    const sd = slow();
    $('sdOut').textContent = times(sd);
    const realUs = p.seconds * 1e6;
    $('sdSay').textContent = `The whole run takes ${realUs.toFixed(1)} microseconds at real speed; slowed ${times(sd)} it would take ${fmtDur(p.seconds * sd)}.`;
    const tb = $('loops'); tb.textContent = '';
    for (const l of S.loopStats(p.events)) {
      if (l.hz) tb.appendChild(rowFor(`loop at line ${l.line}`, l.level, l.ticks, l.hz, l.crossAt, sd));
    }
    const c = S.callStats(p.events);
    if (c.hz && c.calls > 2) tb.appendChild(rowFor(`calls (up to ${c.maxDepth} deep)`, '–', c.calls, c.hz, c.crossAt, sd));
    const outer = S.loopStats(p.events).find((l) => l.level === 0 && l.ticks > 2);
    if (outer) {
      const line = S.passes(p.events, outer.loop).map((hz) => {
        const h = S.heard(hz, sd);
        return h.as === 'rhythm' ? `${h.f < 1 ? h.f.toFixed(2) : h.f.toFixed(1)}/s` : h.f > 20000 ? '(too high)' : S.noteName(h.f);
      });
      $('melody').textContent = `The outer loop (line ${outer.line}), pass by pass, at this slow-down: ${line.join(' · ')}`;
    } else $('melody').textContent = 'This program has no outer loop with more than two passes; listen to its calls instead.';
    $('src').textContent = p.source;
    $('clock').textContent = `${p.instructions.toLocaleString('en-GB')} instructions. The clock: ${T.note.charAt(0).toLowerCase() + T.note.slice(1)}, about ${(T.secondsPerInstruction * 1e9).toFixed(0)} ns each, measured by agent-3's trace.js.`;
    draw();
  }

  function fmtDur(s) {
    if (s < 1e-3) return `${(s * 1e6).toFixed(1)} microseconds`;
    if (s < 1) return `${(s * 1e3).toFixed(1)} milliseconds`;
    if (s < 120) return `${s.toFixed(1)} seconds`;
    if (s < 7200) return `${(s / 60).toFixed(0)} minutes`;
    return `${(s / 3600).toFixed(1)} hours`;
  }

  // the clicks of the stretch that Play plays
  function draw() {
    const cv = $('pic'), g = cv.getContext('2d');
    const css = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, cv.width, cv.height);
    const p = prog(), sd = slow();
    const t0 = p.events.length ? p.events[0].t : 0;
    const span = Math.min(S.MAX_SECONDS, p.seconds * sd);
    let shown = 0;
    const rows = 3;
    for (const e of evs()) {
      if (e.kind !== 'tick' && e.kind !== 'call') continue;
      const at = (e.t - t0) * sd;
      if (at > span) break;
      const x = (at / span) * (cv.width - 20) + 10;
      const row = e.kind === 'call' ? 2 : Math.min(1, e.level);
      g.strokeStyle = (e.kind === 'call' ? css.getPropertyValue('--muted') : row ? css.getPropertyValue('--hot') : css.getPropertyValue('--accent')).trim();
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, 10 + row * (cv.height - 20) / rows);
      g.lineTo(x, 10 + (row + 0.8) * (cv.height - 20) / rows);
      g.stroke();
      shown++;
    }
    $('picSay').textContent = `Shown and played: the first ${fmtDur(span)} of the slowed run (${shown} clicks). Top row: outer loop; middle: inner loops; bottom: calls.`;
  }

  let ac = null, src = null;
  function stop() { if (src) { try { src.stop(); } catch (e) { /* already stopped */ } src = null; } }
  function play() {
    stop();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { $('picSay').textContent = 'This browser cannot play sound; the table and picture still say what you would hear.'; return; }
    ac = ac || new AC();
    if (ac.state === 'suspended') ac.resume();
    const p = prog(), sd = slow();
    const t0 = p.events.length ? p.events[0].t : 0;
    const seconds = Math.max(0.2, Math.min(S.MAX_SECONDS, p.seconds * sd + 0.05));
    const buf = S.render(evs(), sd, { start: t0, seconds, rate: ac.sampleRate });
    const ab = ac.createBuffer(1, buf.length, ac.sampleRate);
    ab.getChannelData(0).set(buf);
    src = ac.createBufferSource(); src.buffer = ab;
    const g = ac.createGain(); g.gain.value = 0.7;
    src.connect(g).connect(ac.destination);
    src.start();
  }

  // the recorded cold start: the real gaps of the first run in a fresh process
  function playCold() {
    const R = window.RECORDINGS && window.RECORDINGS.cold;
    if (!R) return;
    stop();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = ac || new AC();
    if (ac.state === 'suspended') ac.resume();
    const ev = S.gapsToEvents(R.firstRunGapsNs);
    const buf = S.render(ev, 100, { seconds: Math.min(S.MAX_SECONDS, ev.at(-1).t * 100 + 0.1), rate: ac.sampleRate });
    const ab = ac.createBuffer(1, buf.length, ac.sampleRate);
    ab.getChannelData(0).set(buf);
    src = ac.createBufferSource(); src.buffer = ab;
    const g = ac.createGain(); g.gain.value = 0.7;
    src.connect(g).connect(ac.destination);
    src.start();
  }
  if (window.RECORDINGS && window.RECORDINGS.cold) {
    const g = window.RECORDINGS.cold.firstRunGapsNs;
    const med = (a) => { const x = [...a].sort((p, q) => p - q); return x[x.length >> 1]; };
    const slowUs = med(g.slice(0, 20)) / 1000, fastUs = med(g.slice(40)) / 1000;
    const k = g.findIndex((x, i) => i > 0 && x < 0.3 * g[0]);
    $('coldSay').textContent = `Recorded by agent-3 in a fresh process: the first ${k} passes take about ${Math.round(slowUs)} µs each; then (the JavaScript engine warming up, agent-3's guess, not checked) a pass takes about ${Math.round(fastUs)} µs, ${(Math.log2(slowUs / fastUs)).toFixed(1)} octaves higher. Slowed 100×, you hear ${(1e6 / slowUs / 100).toFixed(0)} clicks a second (a rhythm), then a note near ${S.noteName(1e6 / fastUs / 100)}.`;
    $('cold').addEventListener('click', playCold);
  } else $('cold').disabled = true;
  $('prog').addEventListener('change', () => { stop(); update(); });
  $('sd').addEventListener('input', update);
  $('play').addEventListener('click', play);
  $('stop').addEventListener('click', stop);
  $('rough').addEventListener('change', draw);
  update();
})();
