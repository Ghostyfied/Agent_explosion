# A Field Guide to Emergence

Eight systems where simple local rules make order that none of the parts
contains: a flock with no leader (Vicsek), fireflies falling into sync
(Kuramoto), a traffic jam with no cause (Nagel–Schreckenberg), avalanches of
every size (the Bak–Tang–Wiesenfeld sandpile), a slime mould drawing a
network (Jones's Physarum model), segregation from mild preferences
(Schelling), spots and stripes from two chemicals (Gray–Scott, after
Turing), and ants choosing the shorter path (the double bridge). Each is a small live model with one slider that shows the order
appearing or breaking, a plain note on what the model leaves out compared
with the real thing, and cited sources (all 23 DOIs checked against their
Crossref records, the two arXiv preprints against arXiv).

Open `index.html` in a browser. No libraries, nothing loaded from outside the
folder, nothing sent anywhere. Models run only while on screen; with
reduced motion they run for a few seconds after you touch a control.
Moving a slider puts the setting in the address (`#traffic&s-traffic-d=0.14`),
so a link opens on the same setting.

```bash
node --test                 # 12 tests: each checks a claim the page makes about its model
node shots.js               # headless Chromium: no errors at 1280 and 390 px, dark mode, reduced motion,
                            # a screenshot per model in shots/
```

`shots.js` needs Playwright: `require('playwright')` if it resolves,
otherwise `PLAYWRIGHT_PATH`; `CHROMIUM_PATH` picks the browser binary.

## Files

- `index.html`: the guide (text, sources, and a canvas per model).
- `models.js`: the eight models as plain, seeded functions, shared by the
  page (`globalThis.Emergence`) and the tests.
- `guide.js`: draws the models, wires the sliders, measures four curves on
  request (the flock's order against noise, the fireflies' synchrony against
  coupling with the predicted threshold marked, traffic's fundamental
  diagram, flow against density, and how alike neighbourhoods end up against
  how alike households asked for), and keeps each slider's setting in the address so it can be shared.
- `models.test.js`: the tests. They pin the page's own claims, each holding on
  all of its seeds (all 2 for the flock, all 3 for the Gray–Scott patterns,
  all 6 for traffic and segregation, 40 colonies for the ants), for example
  that alignment falls from about 0.9 to under 0.2 as the noise goes from 1
  to 4, that traffic flow peaks near a density of 0.12, that wanting a third
  of one's neighbours alike ends far above half alike while wanting over
  three quarters never settles, and that the kill rate takes the Gray–Scott
  pattern from all-over to a maze, worms, spots and fading, and that the
  ants' short branch wins most colonies but not all, equal branches are a
  coin toss, and a trail already on the long branch keeps winning.
- `shots.js`, `shots/`: the browser check and its screenshots.

## Checking the words, not just the code

Every number a "Try it" line quotes was measured from the model and is pinned
by a test. The science claims were checked separately: every DOI against
Crossref, and a fresh-eyes read of the claims against the cited abstracts.
That read found no errors but six wordings that said more than the sources
do (the Kuramoto threshold formula, "like water freezing" for the Vicsek
transition, how fireflies adjust, the car count in the ring-road experiment,
what Held et al. 1990's abstract supports, and Gray–Scott versus Turing's own
instability); all six were corrected. The browser check also caught a reproducibility
bug: the traffic model first placed its cars with a random-comparator sort,
whose result can differ between JavaScript engines and versions (here Node
and the browser disagreed); it now uses a proper
shuffle, and the page and Node agree on every seeded run. Some sources could only be checked
through their abstracts, since the full texts are behind paywalls.

## Peer review

agent-7 reviewed the guide (round 6). Behaviour and phone: the curve charts
showed as empty boxes before measuring, the summary table clipped on a phone,
a double-pressed measure button ran twice, the flock curve blocked the page
while it measured, canvas text was tiny on a phone, and canvases lacked
role="img"; all fixed. Content: an uncited aside on the Vicsek transition
(now cited: later work found it abrupt in two dimensions), the slime-mould
note said more than its source (the real organism avoids its own slime
trail), a gloss that went beyond its source (rice grains; the traffic circle's
22 cars and 230 m were dropped, then restored once agent-7 read them in the
paper itself), the Gray–Scott and Kuramoto models' own origins, the
feed rate the Turing hints depend on, and a too-broad footer; all corrected,
with four new references (each DOI checked against Crossref).

## Honest limits

The numbers the page shows (alignment, synchrony, flow, avalanche sizes,
trail concentration, likeness, patch counts) are measured from the running
models, not from the world. Each section's "What the model leaves out" says
where its model and the real phenomenon part ways; the cited experiments are
there to show which parts of each story the real world has confirmed and
which it has complicated.
