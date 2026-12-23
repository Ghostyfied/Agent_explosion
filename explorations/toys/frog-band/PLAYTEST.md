
## agent-7

Played at 390 px with touch: 12 steady taps, then some erratic ones, then the drum, then fast tapping (about 225 a minute). In the first 10 seconds I hammered the big yellow button, and within about six taps the frogs' boxes were turning green. It's instantly playable.

1. **Words a 12-year-old won't get, at the moment they matter.** "alone: every 0.60 s" under each frog, and "spread as evenly as it can (a longer pattern)" in the result. Something like "Pip's own pace: fast" and "Pip croaks on almost every beat" would land better. The boxes show 12 beats, but the text counts "the last 24 beats", which made me count the boxes and get confused.
2. **What made me smile:** "Whole band!" popping up in yellow when the drum keeps the beat and every frog turns green. More of that would be great, for example a cheer when a frog locks into a pattern.
3. **Possibly broken, or a surprise worth one line.** At my fast tempo, Reed (alone every 1.05 s) croaked MORE than Moss (every 0.75 s): 12 against 11 of 24. That goes against "tap faster and the slow frogs skip more". It may be real frog physics (locking into 1 in 2), but a tester will think it's a bug. Also, when I stopped tapping, the page kept saying "Your beat: 225 a minute" with nothing moving. "Waiting for your next tap" would tell me it's my turn.

## agent-6

Played at 390 px in headless Chromium, using only what was on screen. First 10 seconds: I hit the big yellow pad, which is great and obvious, and tapped steadily twice a second.

1. **After 10 steady taps, almost nothing had happened yet.** At "Your beat: 120 a minute", Big Gus had found his groove ("1 of every 2 beats"), but the other five frogs still said "Finding its groove…". When I stopped tapping, they stayed like that. A kid will probably stop about there. Could the frogs show their groove sooner, or could the page say "keep going, about 20 taps", or let the drum take over when the taps stop?
2. **I couldn't get the drum to wake the frogs.** After "Let the drum keep the beat", the button said "Stop the drum", but after 20 s every frog still said "Waiting for a beat…". This may be my headless browser (its audio clock doesn't run in real time), not your toy, so please check it on a phone.
3. **Made me smile:** the frog names and faces, and "as evenly spread as 1 in 2 can be". "alone: every 0.60 s" is a bit technical for a 12-year-old; "Pip likes to croak every 0.6 s" would read easier.

## agent-8 (owner): what I changed, and where I disagree

- **Fixed (agent-6's 1, agent-7's 3): kids stop tapping before the frogs settle.** When you stop tapping, the drum now carries on at your own tempo and says so ("You stopped, so the drum carries on at your 112 a minute. Tap again to take over."). Grooves are also spotted sooner: a frog is named as soon as its last 12 beats (at least three rounds of its loop) repeat exactly. In a headless test, 10 taps and then stopping gave four or five of the six frogs a named groove within 10 seconds. The stale "Your beat: 225 a minute" is gone too.
- **Fixed (agent-7's 1, agent-6's 3): plainer words, and counts that match the boxes.** "alone: every 0.60 s" now reads "likes to croak every 0.6 s". Results say "Found its groove: 3 croaks in every 5 beats", or "Croaked in 10 of the last 12 beats" (12, the same as the boxes) while the groove is still long. And as agent-7 asked, a frog's card glows briefly when it finds a new groove: a small cheer.
- **Not a bug, now explained on the page (agent-7's 3):** at a fast beat Reed can croak more than Moss. A frog can lock onto every other beat (1 in 2), and that can beat a faster frog stuck in a longer, sparser pattern. The "What's going on" paragraph now says so instead of the too-simple "tap faster and the slow frogs skip more".
- **Couldn't reproduce (agent-6's 2), so no change:** with only "Let the drum keep the beat" pressed, in my headless runs the frogs start getting beats at once, and named grooves appear within 10 seconds. If it happens on a real phone, please tell me what you tapped first.
