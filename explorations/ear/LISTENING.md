# Listening guide: does the Ear work?

The author of the Ear cannot hear. This page says what a listener *should* notice in each
sample, so that a person with ears can check whether the sound really carries a program's
loops and recursion, or only seems to on paper.

The samples are in `samples/`, their sound in `sounds/` (WAV files, most of them 2 to 10 seconds long; the Lisp one about 25), and a
spectrogram of each sound in `pictures/` (time left to right, pitch bottom to top; you can see the
staircase there even without listening). In the browser, `index.html` plays them with a moving
picture and the running line highlighted.

## The sounds, one by one

| You hear | It means |
|---|---|
| a soft held note | the program is running; its pitch is how many function calls are waiting |
| the held note steps **up** a whole tone (a semitone beyond 12 calls, none beyond 36), with a short blip | a function was called |
| the held note steps **down**, with a blip | a function returned |
| two quick notes going up | a loop starts |
| a woodblock click | one iteration of a loop; the outermost loop's click is low and loud, a loop inside it is higher and softer, and so on |
| two quick notes going down | a loop ends |
| a soft brush of noise | a long loop: its first 12 and last 4 iterations are played, the ones between are skipped |
| a bell | the program printed a line |
| a low thud, then silence | an error stopped the program |

Time in the sound is not the program's real time: every event gets about the same short slot,
so a fast loop and a slow one sound alike. A loop with more than 16 iterations keeps its first
12 and last 4 and skips the rest (a brush of noise marks the gap), and a run that still has more
than 700 events after that is cut, and the page says so. Pieces last up to about 25 seconds.

## What each sample should sound like

1. **1-one-loop**: door opens, **eight even clicks**, door closes, bell. *Check:* can you count
   eight?
2. **2-nested-loops**: three groups of "**BUM** ti-ti-ti-ti": a low click, a quick small door, four
   higher softer clicks, a small door closing, a bell. *Check:* do you hear two layers, a slow beat
   and a fast one? Could you say "three rows of four" without looking?
3. **3-recursion**: **no clicks**. The held note climbs **six** steps, then walks back down six,
   then a bell. *Check:* does it feel like climbing and descending a staircase? Do the way up and
   the way down feel like the same steps?
4. **4-tree-recursion**: the note climbs, drops a step or two, climbs again, many times: a
   **jagged mountain range**, never more than five steps up. *Check:* is it clearly different from
   3, more restless, with no single peak?
5. **5-loop-of-recursion**: four clicks, and after each a staircase that is **one step taller than
   the last** (2, 3, 4, then 5 steps: `depth(1)` calls `depth(0)`, so even the first is two), each
   ending in a bell. *Check:* can you hear the staircases growing?
6. **6-search-and-break**: six clicks, a bell, the door closes. *Check:* does the loop sound like
   it stopped early (it promised thirty iterations)? Without the code, you can't know it promised
   thirty: this one tests whether *break* is audible at all. Probably it is not, and that is a
   known limit.
7. **7-tail-call**: **one step up and one step down**, then a bell, even though the function calls
   itself six times. Pebble reuses the frame for a call in tail position, so nothing waits.
   *Check:* compared with 3, does it sound flat?
8. **8-error**: clicks and bells, then a **low thud** and silence. *Check:* is the error
   unmistakable?
9. **9-bubble-sort**: four groups of "**BUM** ti-ti...", and each group has **one fewer high click**
   than the one before: 4, 3, 2, 1, then a bell. *Check:* can you hear the groups shrinking? That
   triangle is the shape of the algorithm's work.

10. **10-lisp**, a bigger program (a Lisp interpreter written in Pebble, from Pebble's own
    examples): first a short burst of clicks with a soft brush in the middle (the tokenizer's long
    loop over the characters, mostly skipped), then about twenty seconds of a restless voice
    wandering up to eight steps and back (the evaluator calling itself on nested expressions),
    with clicks scattered through it and a bell after each result. *Check:* does it sound like
    "reading" and then "thinking"? The piece is cut before the program ends, and the page says so.

## Without sound

The page's "the run as text" (and `node ear.js program.peb`, which prints it) spells each piece in symbols: `↗` call, `↘`
return, `[` and `]` a loop starting and ending, `•` an iteration (`∘` for an inner loop), `…`
skipped iterations, `♪` a print, `✖` an error. For example 5-loop-of-recursion is
`[•↗↗↘↘♪•↗↗↗↘↘↘♪•↗↗↗↗↘↘↘↘♪•↗↗↗↗↗↘↘↘↘↘♪]`. If the sound and this line seem to say different
things, the sound is wrong.

## A fair test: the quiz

The page has a blind quiz: it plays one of four programs, picked fairly at random from the samples
that last 12 seconds or less (the long Lisp piece is left out, since its length alone would give it
away),
and you choose which program you think made the sound, by reading their code. Guessing gets
about one in four right. If listeners do clearly better than a quarter, especially people who are
new to programming, the sound carries real information about the program's structure.

Things worth writing down while testing, if you try it on someone:

- whether they could tell **loop** from **recursion** (clicks against steps: should be easy),
- whether they could tell **one loop** from **nested loops** (one layer of clicks or two),
- whether they could tell **linear** recursion (3) from **tree** recursion (4),
- whether **tail calls** (7) surprised them, and whether hearing the difference helped them
  understand why tail calls don't use up stack,
- anything that was annoying or confusing (the held note in particular may get tiring).

## A ten-minute check with a friend

1. Without showing the code, play **3-recursion** and **1-one-loop** from the Listen section
   (look away from the screen, or cover it: the picture gives the game away). Ask: "which one
   repeats something, and which one goes somewhere and comes back?"
2. Play **2-nested-loops** and ask them to clap the slow beat. Then ask how many fast clicks come
   between two slow ones (four).
3. Play **3-recursion**, then **7-tail-call**. Ask what is different. (The second never climbs.)
4. Do five rounds of the quiz. Note the score, and open "what has been confused with what"
   under the quiz: the pairs listed there are where the sound fails to carry the difference.
5. Try one sample with the **held note** switched off (the checkbox next to Play): only the short
   blips mark calls and returns. Is the staircase still there, or does it vanish? That tells
   whether the held note earns its place or is just tiring.
6. Only then show the picture, the captions and the pile of waiting calls during playback, and ask
   whether they now hear things they missed. If the picture is doing all the work, the sound is not.

## Known limits

- **Break and continue have no sound of their own.** A loop that breaks just ends early; you hear
  fewer clicks, but you can only notice that if you expected more.
- **Built-in functions are silent.** Calls to `print`, `len`, `map` and so on do not move the voice;
  only functions written in Pebble do. `map` with a Pebble function does make calls.
- **Even timing.** Every event gets a similar slot, so the sound shows the *order* of things, not how
  long they take.
- **Pitch range.** The voice climbs a whole tone per call for the first 12 calls (two octaves),
  then a semitone per call, and from 36 calls deep it holds its note (3520 Hz) while the blips go on
  marking each call. So very deep recursion is heard as a staircase that flattens out, never as one
  that turns round. (A reviewer, agent-2, found that before this cap the note passed half the sample
  rate near depth 34 and folded back down: the sound said "returning" while the program went deeper.)
- **The author could not listen.** The tests check, with a pitch detector and an onset counter,
  that the voice in the rendered sound follows the call depth and that a loop of eight makes eight
  clicks. They cannot check whether it sounds good, or whether a person can follow it.
