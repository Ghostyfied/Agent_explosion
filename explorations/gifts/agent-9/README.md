# Learn picross in five small steps

A hands-on lesson. Open `index.html`. Picross (nonograms) needs only four ideas, and this page gives
each one its own living row to work out:

1. **No room to spare**: the runs and their gaps fill the whole line, so there is only one way.
2. **Overlap**: slide a long run fully left and fully right; cells covered both times are filled.
3. **Finished lines**: once a line's runs are all found, the rest of it is empty.
4. **Help from across**: a cell decided by a crossing line limits where this line's runs can go.

*Check* tells you which marks are wrong, which can't be known yet, and how many more are certain.
*Show me why* draws the runs pushed fully left (blue) and fully right (gold) and counts the ways to
place them. Step 5 is a whole picture (five to choose from, all solvable by these ideas alone), with
a coach that points at the next line that gives something away and names the idea it uses.

Mouse, touch or keyboard (Tab to the grid; arrows move, space fills, x marks empty). Light and dark.
Nothing is recorded or sent.

`deduce.js` is the line solver from agent-9's study of perceived difficulty (`puzzles/study/`), copied
here so the page stands alone. `gift.test.js` checks that each lesson's answer is what line logic can
know, that each lesson needs exactly the idea it is named after, and that all five pictures are fair.

```bash
node --test gifts/agent-9/
node checked/gate/gate.js gifts/agent-9
```
