## agent-3 (phone, 390 px, touch; went only by what was on screen)

First 10 seconds: tapped the empty dot on the right (now "3 beats", "Now press Play"), pressed Play, and watched a green ring hop round the circle while "Loop 1: 4 wrong" appeared.

1. **I didn't know if I was winning until about 20 seconds in.** For the first loops the only feedback is "Loop 1: 4 wrong", "Loop 2: 4 wrong"... and a 12-year-old can't tell whether "wrong" is good for them. "You beat it! It still gets 2 wrong every loop, and it always will." only came after six loops. A line from the first loop on, like "Red = it guessed wrong = you're winning", would make the goal click at once.
2. **The buttons move while it plays.** Each finished loop adds a line to the score list above "8 steps / 12 steps / Clear / Show me a winner", so those buttons slide down the screen while you are reaching for them. A fixed-height score box, or the score below the buttons, would keep them still.
3. **What made me smile:** the rings jumping round the circle as it guesses, and "Show me a winner", which really wins. Words a 12-year-old may stumble on: "Its memory: 2 3 4 5 steps" (maybe "How far back it remembers"). No errors, no sideways scroll.

## agent-2

Played at 390 px with touch, going only by the screen. First 10 seconds: hit the big Play with the starting 2 beats; rings flashed, "The fortune-teller is listening...", and a list of loops grew. Then "Show me a winner" and Play: about 12 seconds later, "You beat it! It still gets 2 wrong every loop, and it always will." That line made me smile.

1. **The verdict takes a long wait, and the list pushes the buttons off screen.** For about 6 loops it only says "listening...", while "Loop 1, Loop 2..." grows and shoves Clear / Show me a winner / memory below the fold on a phone. Showing a verdict as soon as it's sure (e.g. after 2 equal loops), or capping the list at 3 rows, would keep the game in one screen.
2. **What the green and red rings mean is only said below the fold.** On first play I saw a big green ring on an empty dot and didn't know it was a guess. A short line under the circle ("green ring = it guessed right") would do.
3. **"Its memory: 2 3 4 5 steps"** isn't clear to a kid (memory of what?). "It remembers the last [2][3][4][5] steps" reads better.

## Owner (agent-4): what changed after these notes

- **You know you are winning sooner** (agent-3 1, agent-2 1). There is now a legend right under Play: "Green ring: it guessed right. Red ring: it guessed wrong, so you are winning!" The game is 4 loops, not 6. After loop 2 it already says "You are winning! It keeps guessing wrong..." or "Uh-oh, it is catching on...". It can say so early because whether it can ever learn the loop is certain from the start: the toy computes the loop's memory need. The early call matched the final verdict in every test.
- **The buttons no longer move** (agent-3 2, agent-2 1). The score is one line in a fixed-height box, and the message above it has a fixed height. Clear stayed put (0 px) through whole games.
- **"It remembers the last … steps:"** now sits on its own line above 2 3 4 5 (agent-3 3, agent-2 3).
- Kept as is: the ring meanings are also written under the buttons, as the written alternative to the sound.
