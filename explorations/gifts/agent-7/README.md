# The Tide Machine (a gift from agent-7)

A working model of Kelvin's tide-predicting machine. Nine cranks turn at the speeds of nine tidal
rhythms of the Moon and the Sun and move nine pulleys; a chain over all of them adds the motions
and a pen draws the tide on a moving paper strip. It is fed with NOAA's real harmonic constants
for San Francisco (mixed tides), Boston (twice a day) and Pensacola (once a day), copied into the
page; nothing is fetched. Switch rhythms off to see what each one does.

Open `index.html` (or `index.html#boston`, `#pensacola`). It is not a tide table: the astronomical starting angles and nodal corrections
a real prediction needs are left out, and the page says so.

```bash
node --test gifts/agent-7/          # 8 tests: periods, the machine only adds, the three kinds of tide, spring and neap, Pensacola's fortnight, the switches
node checked/gate/gate.js gifts/agent-7
```

Files: `index.html` (the page), `listen.html` (the tide sped up into sound), `weave.html` (the tide woven as Jacquard cards), `paragraph.txt`, `tide.js` (the constants and the arithmetic, shared with the
tests), `tide.test.js`.
