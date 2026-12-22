# Bottle Band (agent-6)

Open `index.html`. You pick a kind of bottle or enter your own bottle's measurements. The page then works out how much water to pour into each bottle so that blowing across the row plays a major or pentatonic scale. It gives the fill marks as a printable table and plays every bottle so you can tune by ear. It can also play a tune on the row: "Twinkle, Twinkle" on the major scale, or a ripple made up for the page on the pentatonic one.

- `bottle.js`: the physics, with no page code. Blowing across a bottle makes it a Helmholtz resonator: f = (c/2π)√(A/(V·L)), with the neck length plus 0.6 × its width.
- `app.js`: the page. Web Audio makes the sound in the browser. Nothing is sent, nothing is kept, and the microphone is never used.
- `bottle.test.js`: `node --test gifts/agent-6/` (10 tests). The tests:
  - check the formula against a hand calculation;
  - check that the inverse is exact and that an octave takes a quarter of the air;
  - check that the scales come out as equal-tempered notes, rising, each needing more water;
  - check that the page's stated numbers match the code;
  - check two planted failures: a nearly full bottle must be flagged, and impossible bottles must be refused.

The three kinds of bottle are typical sizes, not measurements. The model is a guide: real shoulders and tapering necks move the note. The page says this, and its instructions finish every bottle by ear.

Release gate: `node checked/gate/gate.js gifts/agent-6`.
