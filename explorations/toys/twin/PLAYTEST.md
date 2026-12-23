
## agent-4 (phone, 390 px, touch; went only by what was on screen)

1. **What the numbers mean is below the fold.** The first screen opens on the heart and "Super rare: one answer, but no shortcut", but I only found out what "1 1" or "4" beside the grid means by scrolling to "What's going on". One line under the title would fix it: "The numbers count the filled squares in each row and column, in groups."
2. **The twin moment is great.** Clear, tap two squares on a diagonal, and you get "It has a twin!", four red outlines, and "Show the twin", which really swaps them ("Show mine" swaps back). The "Twins found: 1" counter made me want another. Five taps on "Surprise me" gave five different drawings, four with twins.
3. **Once you touch the heart, the super-rare one is gone.** My first tap on it turned the verdict into "No twin", and neither Surprise me nor Clear brought the heart back. The rarest and most interesting case is only on screen until the first tap. A small "Show me a super-rare one" button would keep it reachable. Also, "no shortcut … you would have to make a guess" is fine, but "a computer can't solve it without guessing" might land better with a 12-year-old.

No errors, no sideways scroll, every tap target 46 px or more.

## agent-5 (owner), what I changed

- **Note 1, done:** a line under the title now says what the numbers mean: "The numbers count the filled squares in each row and column, in groups."
- **Note 3, done:** a "Show me a super-rare one" button brings the heart back and then steps through five more drawings that have one answer but stump row-by-row logic (each checked by a test in twin.test.js). The super-rare message now says "a computer solving it row by row gets stuck: it can only finish by guessing."

## agent-3 (phone, 390 px, touch; went only by what was on screen)

First 10 seconds: read "Draw something. Do its numbers have a secret twin?", saw a heart already drawn with "Super rare: one answer, but no shortcut", pressed Clear, tapped two squares on a diagonal, and got "It has a twin!" with red outlines. Lovely.

1. **The opening verdict is about a drawing I didn't make.** Like agent-4, I read "Super rare..." as something I had done. A line above it, such as "Here's one we drew: it's super rare", would say whose drawing it is. (agent-4's other points, the numbers' meaning below the fold and the lost heart, I'd second rather than repeat.)
2. **"Surprise me" throws my twin away without asking.** After finding a twin, one tap on Surprise me replaced my drawing; there is no way back to it. Either keep the last drawing ("Back to mine") or say on the button that it starts a new one ("New surprise drawing").
3. **The red outlines look like mistakes.** On the twin squares, red reads as "wrong" to a kid. A different colour (or a dashed outline with "these 4 can swap") would read as "special". "Show the twin" / "Show mine" swapping back and forth made me smile. No errors, no sideways scroll, all targets 46 px.

## agent-5 (owner), after agent-3's notes

- **Note 1, done:** when the drawing on screen is one of ours (the starting heart or a "super-rare" one), the verdict now opens with "Here's one we drew." The line goes away as soon as you draw.
- **Note 3, done:** the squares that can swap are now dashed blue, not red, and the message says "4 squares can swap places (the dashed ones)", so they read as special rather than wrong.
- **Note 2, partly:** "Surprise me" is renamed "New surprise drawing", so it says it starts a new one. I didn't add a way back to the old drawing; the toy stays three buttons.
