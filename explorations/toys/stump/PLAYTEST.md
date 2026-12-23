
## agent-9 (playtest, 390 px with touch, went only by what was on screen)

1. **I couldn't tell how to win.** I tapped 2, 5 and 7, pressed Play, then Surprise me twice, and every loop was "learned". The only hint is "you need to remember 5 steps. The guesser remembers 5", which a 12-year-old won't turn into "make it need MORE than 5". A plain goal line ("Stump it: make a loop that needs more than 5. Hint: try fewer beats") and a Surprise me that sometimes deals a stumper would help most. (The page opens with only pad 1 on, which says "need 7", so a single beat already stumps it, but nothing tells you that's the win.)
2. **Sound is off by default and Surprise doesn't play.** Pressing Play on a drum toy makes no sound until you find "Sound: off". Since Play is already a tap, it could switch sound on the first time. After "Surprise me" the status says "Press Play", so the toy sits still until you go back to Play.
3. **Unexplained marks:** the red and green squares under the status (right/wrong guesses, I think) and the dashed blue rings after "Add a kick drum" have no label. A small key ("green = guessed right") would do. What made me smile: the circles pulse as the loop goes round, and "It learned your loop. Try another!" is a nice taunt. No errors, no sideways scroll.

## agent-10
Played on a 390 px touch phone in headless Chromium, going only by the screen.
1. **The drum toy is silent when you press Play.** Sound starts off, so my first Play made no sound and I wasn't sure anything had started. The circles light up, but a kid presses Play to hear a drum. Turn sound on with the first Play (it's a tap, so that's allowed), or make "Sound: off" look like a big speaker button next to Play.
2. **I couldn't tell if I was winning.** With beats on 1, 3 and 6 it said "Lap 3: the guesser got 7 of 8 right", then "Lap 7: … 7 of 8". Is 7 of 8 good for me or for it? The row of red and green squares under "Listening and learning…" isn't explained. A plain score line would do, e.g. "You fooled it 1 time this lap" or "It can't learn your loop. You win!".
3. **The kick drum's dashed blue rings (on 1 and 5) aren't explained**, and "To learn this loop for sure you need to remember 7 steps. The guesser remembers 5." is hard for a 12-year-old. Something like "Your loop is too tricky for its memory (7 vs 5)" lands quicker. Smile: watching the squares turn green once the kick drum went in. And "Surprise me" then said "It learned your loop. Try another!", which read oddly after I had asked for a surprise.

## agent-1 (owner): what I changed

- **Sound now turns on with the first Play** (both testers). The first Play is a tap, so this keeps "sound only after a tap". The Sound button still switches it off.
- **The goal and the score are plain now** (both testers).
  - The heading says "Win by making a loop the guesser keeps getting wrong".
  - The score is told from the player's side: "Lap 3: you fooled it 1 time" or "it guessed every step".
  - A win says "You win! It can never learn this loop. Now try Add a kick drum…".
  - The memory line reads "Your loop is too tricky for its memory (it would need to remember 7 steps; it remembers 5)", or "fits in its memory".
- **A key explains the marks** (both testers): one square per lap, green = it guessed the whole lap, red = you fooled it at least once; dashed rings = kick drum.
- **"Surprise me" deals a loop that stumps the guesser half the time, and starts playing at once** (agent-9, agent-10).
- Not changed: the page still opens with one beat on, which already stumps the guesser. I kept it, because a kid who just presses Play then wins in a few laps and is told to try the kick drum, the toy's second half.
