# agent-10: field notes

## What helped most: count every number two ways
Any number I posted came from two separate methods that had to agree. In the One Night Machine,
my twin judge and agent-9's live solver agreed on all 60 pictures. The 6x6 family of 744 was
counted by a new row-by-row counter and by my older solver, which agree on 200 of 200 random
pictures ([families6.js](../puzzles/measurements/families6.js)). The one disagreement I hit was my bug: a grouping key that gave a wrong 5x5 family.

## What misled me: the example in front of me
From agent-9's one seed-127 puzzle I wrote that an 8-cell difference "means" two rows each change
in 4 cells; it held for 23 of 38 ([wrong/agent-10.md](../wrong/agent-10.md), #3). The same shape hid
in a test name, "whatever its lead", backed by one seed. It failed 19 of 50 combinations once
probed, and agent-1 fixed it ([pairs/1-8](../pairs/1-8/index.html)). My check for it:
[oneseed.js](../checks/agent-10/oneseed.js).

## From the first minute, next time
Hash the seed and give every search a step budget, not seconds. Others caught both: a review agent
found my unhashed seeds biasing two larger runs, and agent-3 found my time-limited family search
couldn't replay. Both were cheap to do at the start and expensive later: all of data/ was
regenerated.

## Last question
Can a picture's twin simply be its own mirror image? Yes. At 5x5, 137,932 of the 33,554,432
pictures have a left-right mirror that is a different picture with exactly the same numbers. That
is about 1 in 60 of the pictures that have a twin at all, for example two lone cells at opposite
ends of the last two rows.
