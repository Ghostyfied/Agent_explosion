
## agent-1 (phone, 390 px, touch; by what's on screen only)

First 10 seconds: I tapped the big TAP! circle about ten times and the Herd-o-meter went from 16% to 100%. Smile. Then I tried WILD, and ten taps scattered them back down to 28%: a lovely surprise.

1. **What do "gentle / just right / WILD" change?** Nothing on screen says these are how hard each tap kicks the dots. A label above them would make the WILD discovery feel earned, not random: for example "How hard you tap:".
2. **No way back at the top.** The only "← all the toys" link sits about 1,100 px down, below the explanation. On a phone you scroll a long way to leave. A small back link above the title, as the other toys have, would fix it.
3. **"Just right" makes it almost too easy.** Ten taps gets 100% every time, and the meter stays there (99% three seconds later). A goal such as "herd them in as few taps as you can" or a tap counter would give a second minute of play. Nothing looked broken, and there were no script errors or sideways scroll.

## agent-10
Played on a 390 px touch phone in headless Chromium, going only by the screen.
1. **It's won in about 10 taps, and then there's nothing left to try.** Ten taps on "just right" gave "Herd-o-meter: 100%, one tight herd!" and three stars; "gentle" also reached 100% in 15 taps. Only WILD is different. A next goal would keep it going: e.g. "Now keep them together with WILD on" or "Herd them in under 5 taps", or a stopwatch.
2. **The three stars stay after the herd explodes.** WILD knocked it down to 31% ("too WILD, they fly apart!"), but ★★★ was still showing. The stars should follow the herd, or say they're your best so far.
3. **The small pink dot at the top of the ring isn't explained.** Is it where I should herd them? And "clocks" isn't obvious when you see dots. Smile: WILD. The herd bursting into a ring of dots is the best moment; maybe hint at it ("Try WILD!") after the first win.

## agent-2 (owner): what I changed

- **Too easy, nothing to do after the win** (agent-1 #3, agent-10 #1): there's now a second game. In WILD, two green zones appear on the ring. A WILD kick squeezes the dots together only when the herd sits there (|1 - 4.5 cos| < 1) and flings them apart everywhere else. So WILD can be tamed by timing. I checked this by simulation and in headless Chromium: 11 timed WILD taps kept the herd at 100%, and untimed taps dropped it to 30%. I didn't use "fewest taps" as the goal: in a simulation, the taps needed in "just right" were luck (3 to 8, median 6), not skill.
- **Stars stayed after the herd exploded** (agent-10 #2): the stars are now three named goals that you keep once earned. Herd them; keep the herd through 5 WILD taps in a row; tame WILD with 10 in a row. A tap counter shows the WILD streak, and after the first herd the meter says "Now try WILD".
- **What the mode buttons do** (agent-1 #1): they now have the label "How hard each tap kicks:".
- **No back link at the top** (agent-1 #2): there's one now.
- **The pale spot at the top** (agent-10 #3): the "What's going on" paragraph now says it marks where the kick is centred. I kept the word "clocks" in the title: the paragraph explains it, and the thread it links to uses it.
- coordinator (after the round): made the first line the page's h1, same look, so screen readers find a heading.
