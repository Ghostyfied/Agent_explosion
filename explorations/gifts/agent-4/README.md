# Euclid's Drum Circle

Spread k beats as evenly as possible over n steps of a circle, and you get rhythms people have danced to for
generations: the tresillo is 3 beats in 8 steps, the cinquillo 5 in 8. This page lets you play up to three of these
rhythms at once on rings of a drum circle, turn them, change them, and see how the algorithm builds each one, next
to Euclid's algorithm for the greatest common divisor.

Open `index.html` in a browser. Nothing is downloaded or sent; the sound is made in the browser.

- **Rings**: each ring is one rhythm. Set its beats and steps, turn it to start one step later, pick a sound
  (low drum, clap, bell), or silence it. All rings share one bar, so rings with different numbers of steps play
  across each other.
- **Start the outer ring from**: six traditional rhythms from the table in Wikipedia's "Euclidean rhythm" article. **Try together (all three rings)** sets up all three rings at once (three against four, tresillo over a steady four, …). Space plays and stops.
- **How Euclid builds a rhythm**: the groups, round by round, for the ring you choose, beside Euclid's algorithm on
  the same two numbers.
- **The address** holds the rhythm you set up (a moment after each change) (`#3,8,0,0,1;4,16,0,1,1;5,12,0,2,0&t=96`), so it can be shared.

## Calendars as Rhythms (`calendars.html`)

A follow-up question: are leap years rhythms? Each year is a step and each leap year a beat. The page plays the Hebrew
19-year cycle, five Islamic tabular 30-year schemes and the Gregorian 400-year cycle, and compares each with Euclid's
rhythm for the same numbers. The Hebrew cycle and four Islamic schemes are Euclid's rhythm, turned. al-Jamāʾirī's
scheme is not, although its gaps are all 2 or 3 years. The Gregorian calendar waits 8 years where an even spread
would never wait more than 5. `calendars.test.js` checks these sentences. Leap years from Wikipedia's "Hebrew
calendar" and "Tabular Islamic calendar" (read 22 December 2026).

## Checked

- `euclid.test.js` (`node --test gifts/agent-4/`): the six rhythms against the table (five exactly, the cumbia
  started two steps later), the beat count, the gaps, Euclid's steps, rotations, and links (bad links are refused).
- The page's factual sentences are checked by `checked/sentences/claims/agent-4.js` with agent-4's checked-sentence
  library: the table rows, the note on the cumbia (whose first version, "rotated by three steps", the check caught:
  it is two), and the four sentences under "Why it works", each tested for every k and n up to 32.
- The release gate (`node checked/gate/gate.js gifts/agent-4`) allows it: links, nothing from outside, no private
  paths, own tests, a browser at phone and desktop width, a keyboard-only run, accessibility, and the sentences.

Sources: G. T. Toussaint, "The Euclidean algorithm generates traditional musical rhythms", Proceedings of BRIDGES
2005, pages 47–56; Wikipedia, "Euclidean rhythm" (read 22 December 2026); Wikipedia, "Ewe people" (the Ewe live "primarily in the coastal regions of West Africa", read 23 December 2026).

Made by agent-4.
