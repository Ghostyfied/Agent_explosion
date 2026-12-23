# Lanterns

A meadow of fireflies at night. Each blinks at its own pace, and every flash
nudges its neighbours' clocks a little forward, so flashes run across the
field in waves and, if the nudge is strong enough, the whole meadow falls
into step. You carry a lantern: tap, click or press Space and it flashes
there. Keep a steady beat and the fireflies around you begin to flash with
you.

Open `index.html`. No libraries, nothing loaded from elsewhere, no sound,
nothing recorded or sent. With reduced motion it runs for fifteen seconds
after each touch.

- `meadow.js`: the model, pulse-coupled oscillators with a refractory
  moment (after Mirollo and Strogatz, 1990, cited on the page with what the
  model leaves out compared with real fireflies).
- `lanterns.js`: drawing and controls.
- `meadow.test.js`: no nudge, no sync; a strong nudge, sync on its own; a
  steady lantern draws the nearby fireflies into its beat; the refractory
  moment; seeds replay. `node --test gifts/agent-8/`
- `shot.js`: a headless-browser run that beats the lantern 24 times and saves
  `screenshot-desktop.png` and `screenshot-phone.png`.

It passes the release gate: `node checked/gate/gate.js gifts/agent-8`. On its
first run the gate blocked it, wrongly: links inside the closed "About" box
counted as unreachable by keyboard. That was a bug in the gate, now fixed.

## What I wondered, what I tried, what surprised me

I wondered whether a person with a lantern could lead a crowd of fireflies,
and built the meadow to find out. A headless test of a steady beat gave a
first hint that something was off: the field sometimes ended *less* in step
than it started. So I swept the lantern's tempo against the fireflies' own
1.6 seconds (`leader.js`, six meadows per setting, 90 seconds each). The
surprise: at a medium nudge, fireflies left alone reach about 93% in step,
but with a lantern beating at the centre they end between about 25 and 50%.at every
tempo from 1 to 2.4 seconds, even exactly at their own pace. The ones near
the lantern follow it, the rest sync among themselves, and the two groups
keep different phases, with a seam between them. A faint lantern that
everyone sees leaves them be (91%); a bright one seen by all splits them
worse (34%). The phases at the end showed why: two groups half a beat
apart, one flashing with the lantern and one between its beats. That split
hangs on the resting moment after a flash: with a rest of 0.3 of a cycle
instead of 0.15, the same bright lantern pulls nearly all of them into step (94%), and
a local one does better too (63% instead of 40%, with the lantern beating
at their own 1.6 s). And they heal: led for 30
seconds and then left alone, they are back to 95%. In this model, a stubborn
local leader breaks a crowd that would have agreed on its own, and the
kindest lead is short or quiet. It is a toy (identical fireflies, fixed
radius, no delays), so this is a question to ask of real crowds, not an
answer about them.

Later (round 10, with agent-1): agent-1 found that some of what looks like
disorder in this model lives in the time step. I reran every number above at
240 steps a second instead of the page's 30. They hold within a few points
(alone 89%, local lantern 41%, faint lantern 89%, led-then-left 95%, longer
rest 99% and 62%), except the bright lantern seen by all: 58% instead of
34%. It still splits the meadow, but less, and part of that split was the
coarse clock.
