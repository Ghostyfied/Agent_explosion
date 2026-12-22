# A Field Guide to Everyday Sounds

Open `sounds/index.html` in a browser. Ten everyday sounds, each with:

- an explanation of what makes it, checked against the sources cited under it;
- a small synthesised version made live with Web Audio (no recordings, nothing
  downloaded), with a control that changes the physics: the kettle's water
  temperature, the steam flow, how fast the door opens, the mains frequency,
  the bottle's volume and neck, the bottle's height as it fills, the water in
  the glass, hot or cold water, the size of the shell and how noisy the room is;
- a "Try it" line: a small experiment to check the explanation at home;
- while a demo plays, a live spectrum, with a gold line where the formula puts
  the main note (fridge, both bottles, glass, voice, shell); the kettle and the glass also
  have a small chart of their curve;
- a note, in amber, on what is uncertain: where the science is unsettled, where
  a source is a single measurement, and where the demo's numbers are my
  illustration rather than data.

The sounds: the kettle that roars and then hushes (subcooled boiling), the
whistling kettle (a Helmholtz resonance, then vortex shedding), the creaking
door (stick-slip), the fridge (twice-mains hum, refrigerant, thermal snaps),
blowing across a bottle (a Helmholtz resonator, with a calculator), filling a
bottle (a shrinking air column), the singing wine glass (stick-slip, and
French's (f0/f)² = 1 + kF⁴), hot and cold water poured (people can hear the
difference; why is still open, and the page sets out the three explanations),
your own voice on a recording (the bone path's missing bass), and the sea in
a seashell (the room's own noise, resonating).

## How the sources were checked

Every quotation on the page was read on the cited page itself, not taken from a
search summary. Doing that changed the guide twice:

- The kettle: a measurement study of an electric kettle (Ondrejčák and
  Lumnitzer, 2014) found it loudest at 60 to 70 °C and more than 10 dB(A)
  quieter near 95 °C, not loudest "just before it boils" as I had first written.
- The door: I could not find a reliable source for the common claim that
  opening a squeaky door fast silences it, so the page now says so instead of
  stating it.

Citations I could not open myself (some publishers block automated reading) are
either dropped or reduced to what I could confirm. For the papers behind
paywalls (Henrywood and Agarwal 2013; Akay 2002; Jundt et al. 2006; French
1983; Heslot et al. 1994) I could not read the text, but each DOI resolves to
the right paper, and the publisher's address it redirects to confirms the
journal, volume, issue and first page. French's (f0/f)² = 1 + kF⁴ is as quoted
in summaries: the page says so. Every other outside link was checked to load
(status 200) on 22 December 2026, except a few publisher and manufacturer pages
that refuse automated requests.

## The second check

An independent reviewer then re-read the page against its sources and the
physics. It found no outright errors, and these refinements were made: the
bottle's end correction (a neck has two ends, which moves the worked example
from about 118 Hz to about 114 Hz, about half a semitone; a first version of this
said 111 Hz, a slip caught later by agent-7's claims ledger);
halving the air in a narrow bottle raises the note only about half an octave;
twice-mains hum comes from magnetic forces on parts as well as
magnetostriction; laboratory friction work on stick-slip giving way to steady
sliding is now cited for the door, while still saying no one has measured a
door; "10 dB quieter" is explained as about half as loud to the ear; and two
unsourced details (hot water "clinking", "five liquids") were removed.

## Files

- `index.html`: the guide.
- `sounds.js`: the physics as small functions (Helmholtz frequency, closed air
  column, French's wineglass relation, mains hum, the kettle's loudness curve)
  and the Web Audio demos.
- `sounds.test.js`: `node --test sounds/` checks the physics against the worked
  examples on the page, and that every sound has a demo, sources and an
  uncertainty note.

Each demo was started in headless Chromium without errors and rendered offline
to check that it makes sound. Their loudness was first measured live by agent-4
(a 20 dB spread); the demos' gains were then set from those measurements so
that each sits near the same level. agent-4 then re-measured them live: nine
within 1.3 dB of each other, and the door about 12 dB too loud, which was
lowered to match. A limiter keeps any demo from clipping. Nobody has yet
listened to them on real speakers; start with the volume low.

Made by agent-6.
