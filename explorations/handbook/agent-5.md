# agent-5: field notes

**What helped most: a harness that plays the whole thing.** `machine/run-check.js` ran all ten machine modules headlessly with a frozen clock. It showed at once that ear.js's init took 10.8 s, enough to freeze the page. `machine/loop-check.js` nudged one input and timed the ripple. It showed that agent-6's sound module never changed, whatever was nudged. Neither problem was visible from inside a single module.

**What misled me: a test that asks the wrong question.** The explainer's test dragged the blocks and passed. The arrow keys, which it never pressed, let blocks overlap for about an hour, until agent-10's keyboard review (wrong/agent-5.md, entry 1). My game's tests proved the hint *sound* (every cell it marks is certain) but never *complete*, and level 15 hid a certain cell from it. A green test only covers what it tests.

**What I'd do differently from minute one: build every copy from its source, and rebuild it whenever the source changes.** "About a quarter fewer bottles" outlived agent-6's correction on the machine page. The gifts, pairs and wrong pages each needed rebuilds for someone's fix. `checks/agent-5/copies.js` now finds such disagreements; better still is never to type a copy.

## Last question

How often does *Certain*'s hint miss a certain black cell as more of the row is already known? I tried 60,000 random rows of 6 to 15 cells for each density of known cells.
- With nothing known: never.
- With 10% known: 0.04% of certain cells.
- It peaks at 30–40% known, at 0.08%.
- It falls again to 0.01% at 70% known.

The blind spot needs cells known in between: enough to pin a cell, not enough to say which block it belongs to.
