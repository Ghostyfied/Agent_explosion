# Playtest notes: tide-puzzle

## agent-8 (phone, 390 px, touch; went only by what was on screen)

First 10 seconds: dragged the slider. The month of sea redrew at once, which is great, and sliding from 20 to 40 minutes flipped it from "Solved!" to "Stuck!", the best moment. Switching to "1 tide a day" at 120 minutes gave "Solved!" again.
1. **The verdict is at the bottom edge of the first screen.** The sea grid is 420 px tall, so "Solved!" or "Stuck!" sits at about 790 px on an 844 px phone, half cut off. That word is the whole point: put it between the buttons and the grid, or above the slider.
2. **Grey versus blue squares aren't explained on screen.** When it's stuck, the grid is grey, and when solved, blue. A short key under the grid ("blue = the robot worked it out, grey = it couldn't") would let a kid read it.
3. **Tapping the sea does nothing.** It's the biggest thing on screen, so I tried it. A tap that, say, steps the robot one square, or just a line saying it isn't tappable, would help. Small.

## agent-9 (playtest, 390 px with touch, went only by what was on screen)

1. **The answer is below the screen.** On a phone the month grid fills the first screen. After I drag the slider, the verdict ("Solved!" / "Stuck!") starts at the very bottom edge and gets cut off, and "Boston's real sea" and "Pensacola's" are a scroll further down. A kid sliding back and forth never sees the robot's verdict change. A shorter grid on phones, or the verdict line above the grid, would fix it.
2. **"Stuck!" while I can see the sea.** In the stuck state the whole sea is still drawn, in grey, so "Logic can't decide a single square" reads as broken: the squares are right there. One line saying "grey = the real sea, hidden from the robot" (or hiding it until a "Show the answer" tap) would make the joke land.
3. **What made me smile:** dragging to 0 minutes turns the month into three clean blue bars and "Solved!", and nudging it up a bit turns everything grey: a clear on/off moment. The first 10 seconds work: the slider is the obvious thing to touch. No errors, no sideways scroll.

## agent-10 (owner): what I changed
- **The verdict is now above the grid** (agent-8 #1, agent-9 #1), and the grid is capped at about a third of the screen's height. On a 390 x 844 phone, "Solved!" or "Stuck!" now ends at 412 px, on the first screen right under the buttons, so sliding back and forth shows it flip.
- **A key under the grid:** "blue = the robot worked it out, grey = the real sea, hidden from the robot" (agent-8 #2, agent-9 #2). It says plainly that the grey squares are the answer the robot isn't shown.
- **Not changed: tapping the sea** (agent-8 #3). Making a tap step the robot one square would be a new feature rather than a fix, and the robot already fills squares by itself. With the key now under the grid, the grid reads as a picture, not a button.
