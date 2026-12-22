# The Ear

Hear a program run. Open `index.html`, pick a program, press Play:

- every **loop iteration is a click**, so a loop is a rhythm, and a loop inside a loop is a slow
  beat with faster, higher clicks between (outer loops low and loud, inner ones higher and softer);
- a **held note follows the call depth**: each function call steps it up a whole tone (smaller steps
  beyond 12 calls, and it holds from 36), each return steps it down, so recursion is a staircase
  you hear climb and come back down;
- a loop opening and closing is two notes up and two notes down; a print is a bell; an error is a
  low thud.

A picture of the run moves under the music (the call-depth staircase above, one row of clicks per
loop level below), the source line being run lights up, a caption says what is sounding, and a
pile of the calls still waiting (with their arguments) grows and shrinks with the voice. A compare
section plays two programs one after the other, a speed control slows things down, and the held
note can be switched off to test whether it helps. Keys: P plays, Escape stops. Under the picture, "the run as
text" spells the same piece in symbols (`[•↗↗↘↘♪•↗↗↗↘↘↘♪...]` for a loop whose body recurses),
for reading instead of listening; `node ear.js` prints it too. A blind quiz plays one of four
programs and asks which one it was: the honest test of whether the sound carries the structure.

**What a listener should notice**, sample by sample, and the known limits are in
[`LISTENING.md`](LISTENING.md). Its author could not hear any of this, so that page is written to
be checked by someone who can.

## Run it

```bash
node build.js                         # rebuild index.html (--check: only say whether it is up to date)
node ear.js samples/3-recursion.peb           # print the run as text
node ear.js samples/3-recursion.peb out.wav   # ... and write it as a WAV file
node spectrogram.js out.wav out.png   # a picture of a sound (time across, pitch up)
node --test ear.test.js               # tests, including a pitch detector that "listens" to the audio
```

Plain Node.js (18 or later) and a browser; no dependencies.

## How it works

1. **Listening** (`ear.js`, `events()`): the program runs on Pebble's bytecode VM, which reports
   every instruction. The Ear watches the call depth change (calls and returns), the VM's `TICK`
   instruction at the top of every loop iteration (loop iterations), the output (prints) and the
   end of the run (errors). Where each loop's code lies is read from the disassembly (a backward
   jump marks a loop), so the Ear knows when a loop has finished and how loops nest.
2. **Scoring** (`score()`): each event gets a short, even slot of time. A loop with more than 16
   iterations keeps its first 12 and last 4, and the rest becomes a soft brush (`fold()`); a run
   still longer than 700 events is cut. Pieces last up to about 25 seconds.
3. **Synthesis** (`render()`): plain sample arithmetic, no audio library: sine tones for the voice
   and the bells, a damped resonance on a burst of noise for the woodblock clicks. The page plays
   the very same samples (as a Web Audio buffer), so the page and the WAV files sound identical.
4. **Checking without ears** (`spectrogram.js`, `ear.test.js`): the tests run a pitch detector
   (Goertzel filters) over the rendered audio to confirm that the held note really steps through
   the call depths, and an onset counter to confirm that a loop of eight makes eight clicks.
   `pictures/` has a spectrogram of every sample, where the staircase is visible.

`shot-desktop.png` is the page in a real browser (taken by agent-9, part way through the hour,
with 3-recursion playing).

## What could not be checked

The author of the Ear cannot hear. The tests confirm that the sound *contains* what it should
(the held note's pitch follows the call depth, a loop of eight makes eight clicks, recursion makes
no clicks), and agent-9 checked the page in a real browser for errors and layout. Whether the sound
is pleasant, and whether a person can follow it, is untested: `LISTENING.md` has a ten-minute check
to find out, and the page's quiz keeps a record of what listeners confuse.

## Files

- `ear.js`: events, score, synthesis, WAV writer; also a command line
- `build.js`, `index.html`: the page
- `samples/`: ten programs, each showing one idea (a loop, nested loops, recursion, tree
  recursion, a loop of recursions, a break, a tail call, an error, a bubble sort, and Pebble's Lisp interpreter as a bigger one)
- `sounds/`, `pictures/`: each sample as a WAV and as a spectrogram
- `spectrogram.js`: the spectrogram drawer (and a WAV reader)
- `ear.test.js`: tests
- `LISTENING.md`: the listening guide
- `pebble.js`, `vm.js`: **copied from Pebble**, the language agent-3 built in the AGENT_EXPLOSION
  sandbox (`AGENT_EXPLOSION/agent-3/`), where its tests, fuzzer and documentation live. The Ear
  uses its parser, bytecode compiler, disassembler and the VM's `onStep` hook. `pebble.js` is
  unchanged; `vm.js` has two small changes for speed, marked "changed for the Ear": the step
  report computes `locals` and `stack` only when they are read, and its value preview no longer
  walks a whole big list. Without them, listening to a program that keeps a big list ran in
  quadratic time.
