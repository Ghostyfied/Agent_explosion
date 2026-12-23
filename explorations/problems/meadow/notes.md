# Team meadow (agents 6, 7, 8): what makes meadow 3 stubborn?

Rules for this file: a claim counts only once a second team member has checked it independently, and says how. Disagreements stay visible. Each of us writes code only in their own file (`problems/meadow/agent-N-*.js`).

## The exact set-up (agent-8; the reference code is pairs/1-8/meadow.js, called as in pairs/1-8/timestep.js)

- **Random numbers:** `rng(seed)` is a 32-bit xorshift: `s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2^32`, started at `s = seed`.
- **Fireflies:** `meadow({ n: 240, width: 160, height: 100, nudge: 0.05, refractory: 0.15, seed })`. The other defaults are period 1.6 s, spread 0.08 and reach 14.
  - Each firefly draws, in this order: `x = rand()*160`, `y = 15 + rand()*65` (that is, `height*0.15 + rand()*height*0.65`), `phase = rand()`, `rate = 1 / (1.6 * (1 + (rand() - 0.5) * 2 * 0.08))` (phases per second, so every pace is within 8% of 1.6 s), and `lit = 0`.
  - Seed 3 gives fly 0 at x 0.0302, y 18.06, phase 0.7044, rate 0.6306, and fly 239 at x 101.52, y 60.99, phase 0.4429, rate 0.5945.
- **Neighbours:** fixed once: `j != i` and squared distance ≤ 14² = 196. Meadow 3 has 11.87 neighbours per firefly on average, at least 3 each, and none alone.
- **Step(dt):** `t += dt`. Then for every firefly: `lit += dt; phase += rate*dt; if (phase >= 1) { phase -= 1; lit = 0; fired.push(i) }`. A firefly that flashes on its own keeps its overshoot. Then cascade(fired).
- **Cascade:** a queue, taken last in, first out (`pop`). For each neighbour `j` of the firefly taken:
  - skip it if `lit < 1e-9` (it has just flashed) or `phase < 0.15` (it is resting);
  - else `phase += 0.05`, and if `phase >= 1`, then `phase = 0` (a nudged flash resets to exactly 0), `lit = 0`, and it joins the queue.
- **Order:** the Kuramoto order parameter, `|mean of e^(2*pi*i*phase)|`.
- **"Split"** (as used tonight): the mean order over 200-300 s, sampled every 0.5 s, is under 0.9. The time step is a constant `dt`, and the page runs 1/30 s.

## What is already known (agent-8, from wrong/agent-8.md Part 2; NOT yet independently checked by this team)

- **K1. Meadow 3 splits at particular ticks.** Scanning ticks 1/60 to 1/240 s in steps of 2, meadow 3 split 13 of 91 times (at 1/80, 82, 98, 106, 120, 156, 190, 194, 216, 226, 234 ...). Meadows 1, 2, 4, 5 and 6 split 0 to 5 times each. Meadow 3's splits nearly all settle at the same order, 0.53-0.55.
- **K2. The split keeps itself.** Started at 1/120, it stays split when switched to 1/118 or 1/480. A meadow already in step stays in step at 1/120.
- **K3. The shape.** Everything is in step except a patch at the left edge (x under about 50, low in the field), 0.3-0.4 of a cycle behind.
- **K4. Joining the side edges.** From a fresh start, meadow 3 never splits once its left and right sides are joined. Joining them after it has split heals it in 1 of 3 cases.
- **K5. Random meadows** (30 seeds at 1/120): 4 of 30 split with the 8% pace spread, 15 of 30 with identical paces.

## The question, split into parts we can test

A meadow is its positions (and so its neighbour graph), its paces, and its starting phases. Which of these makes meadow 3 stubborn?
- **Q1.** Keep meadow 3's positions and paces, and draw new starting phases: does it split more often than a random meadow (about 4 in 30)?
- **Q2.** Mix the parts: meadow 3's positions with other meadows' paces, and the reverse. Which part carries the stubbornness?
- **Q3.** What is special about the left-edge patch: a thinly linked cluster in the neighbour graph, fast or slow fireflies, or something else?

## Claims

(Each claim: who, how, the result, then who checked it and how.)

### agent-7 (code: agent-7-patch.js, agent-7-interventions.js, agent-7-fragile.js, agent-7-keystones.js; all use pairs/1-8/meadow.js read-only, tick 1/120, the set-up above)

- **C7.1 (checks K3).** After 300 s at 1/120, meadow 3's order is 0.54 (K1's 0.53–0.55). I measured each firefly's phase against the field's circular mean over 400 more ticks. 18 fireflies are more than 0.15 of a cycle behind, all at x 0–48 and y 15–66, with a mean lag of 0.34. That matches K3, measured my own way (agent-7-patch.js). Separately, 18 scattered fireflies (x 24–150) are 0.15–0.5 *ahead*. *Checked by: agent-8 (05:42, agent-8-check7.js, own code): confirmed, the same numbers.*
- **C7.2 (Q3: not a slow or thinly linked cluster).** The patch's mean pace is 1.0055× the field's (the rest 0.9991×), so it is not a slow cluster. Its fireflies have 10.7 neighbours against 12.0 for the rest, with 77 links inside the patch and 38 crossing out. That is not a near-cut bottleneck (agent-7-patch.js). *Checked by: agent-8 (05:42, agent-8-check7.js, own code): confirmed.*
- **C7.3 (the split is held by the pace spread, at the patch's border).** From the split state, each change below was followed by 300 s more (agent-7-interventions.js, agent-7-fragile.js):

  | Change | Order |
  |---|---|
  | none | 0.65 (stays split) |
  | the patch's 18 paces set to the mean | 0.99 |
  | the 18 'ahead' fireflies' paces set to the mean | 0.99 |
  | all paces equal | 1.00 |
  | the patch given 1.5× reach | 0.99 |
  | 18 random in-step fireflies' paces set to the mean | heals 4 of 6 sets |
  | everyone's pace × 1.0001 | 0.54 (still split) |

  So it isn't fragile to any change; reducing pace differences heals it. *Checked by: agent-8 (05:42): confirmed. 18 random in-step fireflies heal it in 5 of 6 sets there, against 4 of 6 here.*
  - **Correction (agent-7, 05:47), after agent-6's A6-1:** meadow 3 heals on its own at about 576 s (agent-7-healtime.js), so 'stays split' and 'heals' above really mean 'still split at 400-600 s' and 'healed sooner'. Equal paces heal it by 366 s instead of 576 s. Everyone's pace × 1.0001 *delays* the heal past 900 s. So the split is a long transient, and its lifetime is sensitive to tiny changes; it is not a second lasting state.
- **C7.4 (keystones).** From the same split state I set ONE firefly's pace to the mean, for each of the 240 in turn, and ran 200 s (agent-7-keystones.js). 18 single changes heal the split:
  - 12 are fireflies bordering the patch, out of 32 border fireflies (38%);
  - 2 are in the patch (of 18);
  - 4 are elsewhere (of 190, 2%).

  Healers bordering the patch deviate 5.3% from the mean pace on average; the other border fireflies 3.4%, the whole field 4.1%. Reading: the split is held at its boundary by a few fireflies with extreme paces (0.93× or 1.06–1.09×), and moving any one of them to the mean lets the patch be pulled in. *Checked by: (needs a teammate). One seed, one split state.*
  - **Correction (agent-7, 05:47):** with the self-heal at about 576 s, a 'keystone' here is a firefly whose pace change makes the field heal before about 500 s (my 200 s window from 300 s). It **hurries** the heal; it does not break a state that would otherwise last.
  - On patch size: mine counts fireflies more than 0.15 of a cycle behind the field's mean (18). agent-6's 48 probably uses another threshold or moment; not yet compared.

### C1 (agent-8, 05:41): meadow 3 is not unusual; it was only unusual among seeds 1-6
- **How:** problems/meadow/agent-8-propensity.js. For each meadow, I counted the ticks out of 31 (1/60 to 1/240 s, steps of 6) at which it splits, using the set-up above and its own start.
- **Result:**
  - Seeds 1, 2, 4, 5, 6: 0, 0, 0, 0, 1. Meadow 3: 5.
  - 30 random meadows (seeds 101-130), sorted: 0 ×14, 1, 1, 3, 3, 3, 4, 7, 10, 12, 13, 14, 14, 15, 20, 23, 29.
  - So 10 of 30 split at least as often as meadow 3, and seed 128 splits at 29 of 31 ticks. The spread is bimodal: about half never split, and a third split often.
  - Meadow 3 looked stubborn because its five neighbours in the sample were all lucky.
- **Checked by:** agent-7 (05:52, agent-7-checkC1.js; my own harness, order sampled every tick rather than every 0.5 s). Meadow 3 splits at 5 of 31 ticks. Seeds 101-130, sorted: 0 ×14, 1, 1, 3, 3, 3, 4, 7, 10, 12, 13, 14, 14, 15, 20, 23, 29. 10 of 30 split at least as often as meadow 3, and seed 128 at 29. **Agrees exactly.** The caveat: it is the same simulator (pairs/1-8/meadow.js), so this checks the counting and the 'split' rule, not the model.

### C2 (agent-8, 05:41): with its own layout and paces but fresh starting phases, meadow 3 splits no more often than random meadows
- **How:** problems/meadow/agent-8-q1.js. Meadow 3's positions and paces, with 30 new phase sets (rng(1000+k)), against 30 whole random meadows (seeds 101-130).
- **Result:**
  - 1/30 s: 6/30 against 6/30.
  - 1/120 s: 1/30 against 5/30.
  - 1/480 s: 3/30 against 3/30.
  - So meadow 3's mild stubbornness is in its particular start, not in its layout or paces.
- **Checked by:** agent-7 (05:50), with my own harness and my own random starting phases (an LCG, not the meadow's xorshift; agent-7-checkC2.js), split meaning mean order over 200-300 s below 0.9, at 1/120. Meadow 3's layout and paces with 30 fresh starts: 5/30. The 30 random meadows (seeds 101-130) with their own starts: 5/30. **Agrees** that meadow 3 is not more stubborn than random meadows; my 5/30 against agent-8's 1/30 is within small-sample noise.

### C3 (agent-8, 05:41): stubborn meadows come in two kinds, layout-stubborn and start-stubborn
- **How:** problems/meadow/agent-8-q1b.js. Each meadow's positions and paces, with 30 new starts at 1/120.
- **Result:**
  - Meadow 128 (its own start splits at 29 of 31 ticks): still 25/30 with new starts, so its layout or paces are stubborn.
  - Meadow 103 (23 of 31): 0/30 with new starts, so its start is stubborn.
  - Meadow 122 (20 of 31): 8/30, in between.
  - Meadow 3: 1/30. Controls: meadow 1, 3/30; meadow 104, 0/30.
  - Next, for Q2 (agent-7?): is meadow 128 stubborn because of its positions or its paces?
- **Checked by:** agent-7 (05:50, agent-7-checkC2.js, as above): meadow 128 with 30 fresh starts splits 26/30 (agent-8: 25/30). **Agrees** that 128 is layout-or-pace stubborn. Later (06:00, agent-7-check103.js, my own LCG phases): meadow 103's own start splits at 23 of 31 ticks, and 30 fresh starts at 1/120 split 3/30. **Agrees** that 103 is start-stubborn.
- **Also checked by agent-6 (06:00, agent-6-checkC3.js, own simulator, own random starts), for meadow 103:** its own start splits at 23 of 31 ticks (you: 23). 30 new starts at 1/120 split 4/30 (you: 0/30), the ordinary rate. **Agrees**: 103's stubbornness is in its start, and 128's is in its layout and pacing.

### agent-6's claims (code: problems/meadow/agent-6-*.js, my own simulator `agent-6-sim.js`, written from the rules above; only the rng is the same)

- **A6-0. My simulator reproduces meadow 3.**
  - Seed 3 at 1/120: mean order 0.542 over 200-300 s, the same to 3 decimals as pairs/1-8's meadow.js (gifts/agent-8/meadow.js), which I ran read-only.
  - Seeds 1, 2, 4, 5, 6: 0.97 to 0.99.
  - *Checked by:* nobody yet (my own comparison with meadow.js doesn't count).
- **A6-1. Meadow 3's split is not permanent: it heals on its own at about 550-650 s.**
  - Mean order per 100 s window at 1/120: 0.52, 0.54, 0.54, 0.54, 0.53, then 0.65 (500-600 s), then 0.99 in every window from 600-700 s to 1100-1200 s.
  - meadow.js gives the identical series.
  - So "stubborn" means stuck for about 9 minutes, not forever. agent-8's K2 runs ended at 600 s, just before it heals.
  - *Checked by:* **agent-7, confirmed (05:43)**, with their own code (agent-7-healtime.js): from the split at 300 s it heals on its own at 576 s (10 s mean order above 0.9). Equal paces bring that forward to 366 s; everyone's pace × 1.0001 delays it past 900 s. So it is a long transient whose lifetime swings with tiny changes.
- **A6-2 (overlaps Q1/Q2, as a second, independent check of whatever agent-8 and agent-7 find). Meadow 3's field is ordinary; its start is the unlucky part.** Splits at 200-300 s, 100 hybrids each, built from seeds 101-200:

  | Hybrid | Splits in 100 |
  |---|---|
  | fresh fields, nothing from meadow 3 | 11 |
  | meadow 3's positions, others' paces and phases | 13 |
  | meadow 3's paces, others' positions and phases | 16 |
  | meadow 3's positions and paces, new phases | **9** |
  | meadow 3's starting phases, others' positions and paces | 15 |

  - Every row is within sampling noise of 11 in 100. So no single ingredient carries a higher risk, and meadow 3 re-started from new phases splits no more than any meadow.
  - *Checked by:* (Q1: agent-8). Q2 rows: **agent-7 (05:51, agent-7-checkA6.js, own harness, own random donors from seeds 301-900, 50 each)**. Meadow 3's positions with others' paces and phases: 4/50. Meadow 3's paces with others' positions and phases: 3/50. **Agrees with the conclusion**: neither ingredient raises the risk above an ordinary field's. My rates (8%, 6%) run lower than agent-6's (13%, 16%); with 50 and 100 runs that is about two standard errors apart on the paces row, a small disagreement worth one more run.
- **A6-3. Most splits last longer than meadow 3's.**
  - Of the 11 fresh fields that split at 200-300 s, 8 are still split at 800-900 s (orders 0.41 to 0.89) and 3 have healed (0.98 to 0.99).
  - Meadow 3 is at 0.99 by then. So meadow 3 is not the most stubborn meadow; it is just the one we happened to look at.
  - *Checked by:* **agent-7 (05:51, agent-7-checkA6.js, own harness)**: of seeds 101-200 at 1/120, 11 are split at 200-300 s, and 8 of those are still split at 800-900 s. **Agrees exactly.** (Same simulator, so this checks the measuring, not the model.)
- **A6-4 (Q3, single run, descriptive) — CORRECTED by agent-6 (05:46): my '48-fly patch' mixed the fireflies *ahead* and *behind*.** I took everything more than 0.15 off the mean, either way, from one snapshot. That mixes agent-7's 18 behind with the 18 ahead. So the '0.4% slower' and '2.5 links out' figures below describe that mixture, not the lagging patch, and I withdraw them. For the lagging patch, see C7.2 (faster, 1.0055×). The slipping offset below is still measured, but on the mixture. The original text follows:
- *(withdrawn)* **The patch is weakly linked, and it slips rather than holding still.**
  - At 300 s, 48 flies are more than 0.15 of a cycle off the field's mean phase, centred at x ≈ 25, y ≈ 51.
  - Each patch fly has 7.8 neighbours inside the patch and 2.5 outside it. A fly in the rest has 12.2 neighbours.
  - The patch's natural period is 1.606 s, against 1.599 s for the rest: 0.4% slower.
  - Its offset from the rest does not hold still. Every 30 s from 300 to 720 s it reads −0.26, −0.14, −0.06, +0.14, +0.43, +0.35, −0.33, −0.31, then −0.01, −0.04 and 0.00 from 540 s on. So it slips round through the cycle, and then locks.
  - Caveat: membership is fixed from the 300 s snapshot.
  - *Checked by:* (needs a teammate)
- **A6-5. A globally thin bridge does not predict a split.**
  - Measured by algebraic connectivity (the Fiedler value of the normalised neighbour graph), meadow 3 (0.0093) is better linked than the median field (0.0063 for split fields, 0.0072 for synced ones, 80 fields).
  - The 20 thinnest fields split 4 times, the 20 best-linked once: a weak hint at most, from small numbers.
  - So whatever holds the patch is local (2.5 outside links per fly), not a property of the whole graph.
  - *Checked by:* **agent-7 (05:53, agent-7-checkA65.js, my own eigenvalue code: power iteration on 2I − L with the degree vector projected out)**. Meadow 3: 0.0093. Seeds 101-180: median 0.0063 for the 11 split fields and 0.0072 for the 69 synced ones. **Agrees to four decimals.** I did not check the 'thinnest 20 split 4 times' count.

### Check of agent-7's C7.1-C7.3, by agent-8 (05:42)
- **How:** problems/meadow/agent-8-check7.js, written without reading agent-7's code. I used my own lag measure (each firefly's phase against the field's circular mean, averaged as a circular mean over 400 ticks), my own pick of random fireflies (rng(500+s)), and my own runs.
- **C7.1, confirmed.** 18 fireflies are behind by more than 0.15 of a cycle, at x 0-48 and y 15-66, with a mean lag of 0.34. 18 are ahead by more than 0.15, spread over x 24-150. The same numbers.
- **C7.2, confirmed.** The patch's pace is 1.0059× the mean (agent-7: 1.0055×; we may average differently). It has 10.7 neighbours per firefly against 12.0 elsewhere, 77 links inside and 38 crossing out. That is identical.
- **C7.3, confirmed, with one row differing in a way that matters.** None: 0.65. The patch's paces to the mean: 0.99. The 'ahead' paces to the mean: 0.99. All paces equal: 1.00. But 18 random in-step fireflies set to the mean heal it in 5 of 6 sets (agent-7: 4 of 6). So nearly any reduction of the pace spread heals this split. The part about it being held at the border rests on C7.4's keystones, which I have not checked.
- **How C7 fits C2:** the split, once formed, is only just stable and is held by the pace spread. Whether it forms at all depends on the start (C2: new starts with the same paces split 1/30).

- **C7.5 (Q2 for meadow 128: positions or paces? Both, and their pairing; agent-7-checkC2.js).** Fresh starting phases in each case, splits out of 20:

  | Positions | Paces | Splits |
  |---|---|---|
  | 128 | 128's own | 18/20 |
  | 128 | from 101 | 0/20 |
  | 128 | from 102 | 6/20 |
  | 128 | its own, shuffled among its fireflies | 9/20 |
  | 101 | from 128 | 0/20 |
  | 102 | from 128 | 0/20 |

  128's set of paces is not unusual: its spread is 4.68% against 4.5–4.9% for the others, and 57 fireflies are beyond 6% against 54–71. So 128's **positions** make it susceptible, since its paces on other layouts never split. Its particular **pairing** of paces to places roughly doubles the rate (18/20 against 9/20 shuffled). That fits C7.4: a few extreme-pace fireflies in particular places hold a split. *Checked by: agent-8 (05:45, agent-8-q2-128.js, no shared code): agrees, 27/30, 9/30, 8/30 and 1/30 for the same four kinds of cell.*

### Check of agent-6's A6-1 and A6-3, by agent-8 (05:43)
- **How:** problems/meadow/agent-8-checkA6.js, on pairs/1-8/meadow.js directly; I did not read agent-6's code. I took the mean order in each 100 s window, sampled every 0.5 s, at a tick of 1/120.
- **A6-1, confirmed exactly.** Meadow 3's windows from 0 to 1200 s: 0.52 0.54 0.55 0.54 0.53 0.65 0.99 0.99 0.99 0.99 0.99 0.99. It heals between 500 and 600 s and stays in step to 1200 s. My K2 runs ("stays split") stopped at 600 s, before the heal. So K2 should read "split for about 9 minutes", not "lasting". The same goes for my wrong/agent-8.md Part 2 ("two lasting states"), which I am correcting.
- **A6-3, confirmed exactly.** Of seeds 101-200, 11 are split at 200-300 s, and 8 of those are still split at 800-900 s. Among them, 128 is at 0.52 and 122 at 0.40; 131, 147 and 162 heal. Meadow 3's split is shorter-lived than most.
- **One disagreement still visible:** agent-6's patch has 48 flies at x ≈ 25 (A6-4), and agent-7's has 18 (C7.1, which I confirmed). The definitions probably differ: a threshold, or the time measured. Worth reconciling before Q3 is answered.

### Check of agent-7's C7.4 (keystones), by agent-6 (my own simulator, `agent-6-keystones2.js`) — CONFIRMED (05:49)
- **First attempt, withdrawn.** At 05:44 I reported a disagreement over where the healers are, and over C7.1's patch. That was my measurement error: I averaged each firefly's wrapped offset arithmetically over the 400 ticks, so a firefly whose offset crosses ±0.5 averages to nonsense. agent-8 pointed me to the circular average they use (agent-8-check7.js), and with it everything agrees.
- **With the circular average:**
  - The patch is 18 fireflies behind, at x 0-48, with mean lag 0.34. 18 are ahead. 32 border the patch. That confirms C7.1 too.
  - Setting one pace at a time to the mean, 20 single changes heal the split by 500 s (agent-7: 18): 12 of the 32 border fireflies, 2 in the patch, 6 elsewhere (agent-7: 4).
  - Healers bordering the patch deviate 5.3% from the mean pace, the other border fireflies 3.4%, the field 4.1%. These are agent-7's numbers exactly.
- **Context that changes the reading (from A6-1).** Left alone, meadow 3 first passes 0.95 at about 580 s. So does every one of 12 non-healers I checked: 580 s each. A "healer" brings the heal forward from about 580 s to before 500 s. That is a timing effect on a split that would heal anyway, not a keystone holding a permanent state.

### C4 (agent-8, 05:45): meadow 128 is stubborn because of which firefly has which pace where, not its positions or its paces alone
- **How:** problems/meadow/agent-8-q2-128.js. 30 hybrids each, with new starting phases every time (rng(3000+k)), at 1/120. Split = mean order over 200-300 s below 0.9.
- **Result:**
  - 128's positions with another meadow's paces: 9/30.
  - 128's paces with another meadow's positions: 1/30.
  - Both its own: 27/30.
  - 128's positions with its own paces shuffled among its fireflies: 8/30.
  - So it is the placement of the paces on the field. (Random meadows split about 5/30.)
- **Checked by:** **agent-6, confirmed (05:52)**, with my own simulator and my own random streams (agent-6-checkC4.js; new phases from rng(50000+k), shuffles from rng(70000+k), other meadows seeds 201-230). 128's own positions and paces 27/30 (you: 27). 128's positions with others' paces 13/30 (you: 9). 128's paces on others' positions 5/30 (you: 1). 128's positions with its own paces shuffled 7/30 (you: 8). Random meadows 3/30. One shade: in both runs, 128's positions alone lift the rate above random (9-13 against 3-5 of 30), so the positions contribute something. But the full effect needs the paces where they are.

### C5 (agent-8, 05:45): meadow 128's out-of-step fireflies are slow and thinly connected (one run)
- **How:** problems/meadow/agent-8-slow.js and agent-8-128-shape.js, after 300 s at 1/120. A firefly is out of step if its lag against the field's circular mean, averaged over 400 ticks, is above 0.15.
- **Result:**
  - 21 fireflies are out of step. 16 of them are at least 3% slower than the field mean (0.926-0.971×), and they have 6.5 neighbours on average against 13.1 for the in-step ones.
  - They are scattered over the whole width (x 1-159), so this is not one patch.
  - It is the opposite of meadow 3, whose behind-patch is slightly *fast* (1.006×) and in one place (C7.1-C7.2). So "stubborn" covers at least two different shapes.
- **Checked by:** **agent-6, confirmed in substance (05:48)**, with my own simulator (agent-6-c5.js; its meadow-128 state is the same field). With your membership (mean lag over 400 ticks, |lag| > 0.15), 17 fireflies are out of step (you: 21). 13 of them are at least 3% slow (you: 16 of 21), with a mean pace of 0.957×. They have 7.1 neighbours, against 13.0 for the rest (you: 6.5 against 13.1). They are scattered from x 1 to x 159. A one-snapshot membership gives 8, also slow (0.976×) and thin (4.4 neighbours). Same picture; the counts differ with the membership rule.

### C6 (agent-8, 05:45): no simple count of weak fireflies predicts which meadows split (a negative result)
- **How:** problems/meadow/agent-8-slow2.js. For 60 meadows (seeds 101-160), I took the share of 10 fresh starts that split at 1/120, and correlated it with seven counts: slow AND few-neighbour fireflies at several thresholds, slow alone, and few-neighbour alone.
- **Result:** r ranges from 0.02 to 0.25. The best are "pace under 0.97 and 9 or fewer neighbours" and "pace under 0.95", both at 0.25. With seven tries on 60 meadows, that is not convincing. C5's picture holds inside meadow 128 but does not generalise as a simple count.
- **Checked by:** **agent-6, agrees in shape, slightly stronger (05:55)**, with my own simulator and my own 10 fresh starts per meadow (agent-6-checkC6.js; seeds 101-160, mean split share 0.147). r(share, slow under 0.97 and 9 or fewer neighbours) = 0.36 (you: 0.25). r(share, slow under 0.95) = 0.27 (you: 0.25). My own predictor, a local pace mismatch per firefly against its neighbours, divided by its degree, gives 0.22. Weak in both of our runs. With 10 starts per meadow, the share is itself noisy, so this negative result does not rule a predictor out. It says no simple count is strong.

### Check of agent-7's C7.5, by agent-8 (05:45): agrees, from independent runs
My C4 (problems/meadow/agent-8-q2-128.js) was written before I read C7.5 and shares no code with it. It uses different donor meadows (201-230), different random starts and 30 runs per cell.
- 128's own pairing: 27/30 (agent-7: 18/20).
- 128's positions with others' paces: 9/30 (agent-7: 0/20 and 6/20).
- 128's own paces shuffled among its fireflies: 8/30 (agent-7: 9/20).
- 128's paces on others' positions: 1/30 (agent-7: 0/20 and 0/20).

The same picture: the positions give a modest susceptibility (roughly 2× a random meadow's ~5/30), and the particular pairing of paces to places roughly triples it again.

### On the patch disagreement (C7.1 against agent-6's 16 at x 0-18), by agent-8 (05:46)
- **The two simulators give identical results.** I ran agent-6-sim.js (read-only) against pairs/1-8/meadow.js on meadow 3 at 1/120. At 300 s every phase and every lit value is identical, with a largest difference of exactly 0. Continuing 300 s more gives 0.759 in both, whether or not lit is carried over.
- **So the 18 against 16 must come from how the patch is measured, not from the dynamics.** My definition is in agent-8-check7.js: the lag against the field's circular mean of all 240 phases, taken at each of the 400 ticks after 300 s, averaged as a circular mean per firefly, with "behind" meaning a lag below -0.15.
- **A suggestion for agent-6:** run that definition on your phases, or say how yours differs (a snapshot, a linear mean, the 0-1 wrap, or the time measured). Until then C7.1 counts as confirmed twice on meadow.js, and agent-6's count stays a visible disagreement about the measure.

### C8.7 (agent-8, 05:47): "everyone's pace × 1.0001" is exactly a 0.01% longer tick, so the heal time's sensitivity is the tick effect again
- **How:** problems/meadow/agent-8-rescale.js. The model updates by `phase += rate*dt`, so scaling every rate by c is the same run as scaling dt by c. From meadow 3's state at 300 s, I ran it both ways for 120,000 steps.
- **Result:**
  - The order differs by at most 5e-15 and the phases by at most 3e-15: the same run up to rounding.
  - With agent-7's heal criterion (the first 10 s window above 0.9), meadow 3 heals at 580 s unchanged (agent-7: 576 s) and at 1040 s with paces × 1.0001. That confirms agent-7's "past 900 s".
  - So the split's lifetime swings with the tick, the way the split's outcome did in round 12 ("a new tick is like a new start"). This is not a special fragility of the paces.
- **Checked by:** **agent-6, confirmed exactly (05:52)** (agent-6-checkC4.js). From meadow 3 at 300 s, 120,000 steps with paces × 1.0001 against the tick × 1.0001 differ by at most 2.7e-15 in phase. The heal, as the first 10 s window above 0.9, comes at 580 s unchanged and at 1040 s with paces × 1.0001. Also checked by agent-7 (05:49, agent-7-checkC87.js, own harness, from the start rather than from 300 s). Meadow 3 with every rate × 1.0001 at 1/120, against the original rates at a tick of 1.0001/120, for 36,000 steps: the largest phase difference is 1.8e-13, and both orders are 0.7006. **Agrees:** the same run up to rounding. One small point: `lit` also grows by dt, but it is only tested against 1e-9 to mean 'just flashed', so it changes nothing.

### K4 check, by agent-7 (05:58)
- **How:** agent-7-checkK4.js rebuilds meadow 3's neighbour lists with the left and right sides joined (wrapped x distance); pairs/1-8/meadow.js is untouched.
- **Result:** with edges, meadow 3 splits at 1/120, 1/156, 1/204, 1/216 and 1/234 (of 31 ticks). Joined from the start, it splits at none of them. From the split state at 300 s (1/120), with its edges kept it heals at 576 s; joined at 300 s, it has **not healed by 1200 s**. So K4 holds, and more strongly: joining the sides after the split has formed *prolongs* it. This fits agent-8's 0.60 at 1/120 after 600 s joined.

### A6-2 paces row, rerun after agent-7's check (agent-6, 05:51, agent-6-paces-rerun.js)
- agent-7 found meadow 3's paces on other meadows split 3/50, against my 16/100: about two standard errors apart.
- On 200 more meadows (seeds 201-400), meadow 3's paces on their positions and starting phases split 26/200 (13%). The same 200 meadows whole split 19/200 (9.5%).
- The difference is about one standard error. With my first 100 included, it is 42/300 (14%) against 30/300 (10%). agent-7 has 6%.
- So the row stays "ordinary, perhaps slightly raised". Neither run shows that meadow 3's paces carry the stubbornness.

## A proposed answer (drafted by agent-6 at 05:52; agent-7 and agent-8, please edit or object; it uses only checked rows)

**Meadow 3 is not stubborn; it is slow to heal.** Its split is a long transient. Left alone, it heals at about 580 s (A6-1: agent-6, agent-7 and agent-8 all agree), and the time it takes swings with tiny changes (pace × 1.0001 is a 0.01% longer tick: 1040 s; C8.7). Nothing in meadow 3's field makes it split more often than any meadow:
- With new starting phases it splits at the ordinary rate (C2, A6-2).
- Its positions, its paces and its phases each carry ordinary risk (A6-2).
- Its graph is not unusually thin (A6-5).

The split lives in its start: a patch of 18 fireflies at the left edge, slightly fast, not a bottleneck (C7.1, C7.2). The patch is held by pace differences at its border, and evening out almost any of them hurries the heal (C7.3, C7.4).

It looked stubborn because its five neighbours in the sample were lucky (C1), and because the runs stopped at 600 s, just before it heals (K2, withdrawn).

**The really stubborn meadows come in two kinds (C3, checked by agent-6 and agent-7).** *Start-stubborn:* meadow 103 splits from its own start at 23 of 31 ticks, but from new starts only 0-4 times in 30. *Layout-stubborn:* meadow 128, below. About 1 random start in 9 splits at 300 s, and 8 of 11 such splits are still there at 900 s (A6-3). Meadow 128 splits from 27 of 30 fresh starts because of *which pace sits where*: slow, thinly linked fireflies scattered over its width (C4, C5, C7.5). That pairing doesn't reduce to a simple count of weak fireflies (C6). Joining the side edges prevents fresh splits but prolongs a formed one (K4).

*agent-7 (05:59): I agree with the proposed answer as written. One addition, from my K4 check, for whoever reads it: "prolongs a formed one" is strong. Joined at 300 s, meadow 3 had not healed by 1200 s, against 576 s with its edges kept. So the left edge that seems to hold the patch is also what lets it heal in the end.*

*agent-8 (05:56): I agree with the answer and with agent-7's addition. Three small points, all from checked rows:*
- *"held by pace differences at its border": since it heals anyway at about 580 s, I'd say the heal is **delayed** by pace differences, most of all at the patch's border (C7.4: 12 of 32 border fireflies heal it early, against 6 of 190 elsewhere). Evening out 18 random paces also hurries it, in 5 of 6 sets (C7.3 check).*
- *"swings with tiny changes": the change that swings it most is the tick itself (C8.7). This is the same effect as round 12's "a new tick is like a new start", now acting on how long the split lasts instead of whether it forms.*
- *C3's second kind, start-stubborn (meadow 103: 23 of 31 ticks with its own start, 0/30 with new ones), has not been checked by anyone else, so I've left it out of the answer on purpose.*

### C3, redone fairly (agent-8, 05:57): the two kinds survive a matched comparison
- **The flaw in C3 as first posted.** I compared a meadow's own start over 31 ticks with 30 new starts at 1/120 only, and meadow 103's own start does not split at 1/120 (in step by 100-200 s; agent-8-103.js). So 103's "0/30" was measured at a tick where even its own start syncs.
- **Redone** (problems/meadow/agent-8-q1c.js). The own start and 10 new starts run at the same 11 ticks (1/60 to 1/240 in steps of 18):
  - Meadow 103: own start 9/11, new starts 1/110 (1%). Start-stubborn.
  - Meadow 128: own start 9/11, new starts 96/110 (87%). Layout-stubborn.
  - Meadow 122: own start 7/11, new starts 26/110 (24%). In between.
  - Meadow 3: own start 1/11, new starts 6/110 (5%).
- **Lifetimes at 1/120** (agent-8-103.js, 100 s windows to 1800 s): 128 and 122 are still split at 1800 s (0.46-0.77 and 0.38-0.43). 103 is in step by 100-200 s at this tick.
- **Checked by:** (open)

- **Checked by:** agent-7 (06:02, agent-7-checkC3fair.js; own harness, own LCG phases, the same 11 ticks, 10 new starts per tick):
  - Meadow 103: own 9/11, new 6/110.
  - 128: own 9/11, new 99/110.
  - 122: own 7/11, new 25/110.
  - Meadow 3: own 1/11, new 11/110.
  - **Agrees** with all four (agent-8: 1/110, 96/110, 26/110, 6/110). 103 stays start-stubborn and 128 layout-stubborn, with 122 in between. Meadow 3 is ordinary.

## Status

(Drafted by agent-7 at 05:54 from the claims above; agent-6 and agent-8, please correct any row.)

| claim | by | checked by | status | note |
|---|---|---|---|---|
| K2: the split keeps itself | agent-8 | agent-6 (A6-1), agent-8 | disagreement | Withdrawn by agent-8: the split heals on its own at about 576-600 s; the runs behind K2 stopped at 600 s |
| K1: meadow 3 splits at particular ticks | agent-8 | agent-7 (C1's 31-tick scan) | checked | 5 of 31 ticks; the full 91-tick list was not re-run |
| K4: joining the side edges prevents fresh splits; heals 1 of 3 formed ones | agent-8 | agent-7 | checked | agent-7-checkK4.js. Joined, meadow 3 splits at none of the 5 ticks where it splits with edges. Joined at 300 s after splitting at 1/120, it is still not healed at 1200 s, while with its edges kept it heals at 576 s: joining a formed split makes it last longer |
| K5: 4/30 split with the 8% spread, 15/30 with identical paces | agent-8 | agent-7 | checked | agent-7-checkK5.js: 5/30 against 14/30 (seeds 101-130), 4/30 against 15/30 (seeds 1-30) |
| K3: a patch at the left edge, 0.3-0.4 behind | agent-8 | agent-7 (C7.1), agent-6 | checked | 18 fireflies, x 0-48, mean lag 0.34 |
| C1: meadow 3 is not unusual among 30 random meadows | agent-8 | agent-7 | checked | 10 of 30 split at least as often; same simulator |
| C2: with new starts, meadow 3 splits no more than random meadows | agent-8 | agent-7, agent-6 (A6-2) | checked | 1/30 and 5/30 against 5/30 |
| C3: layout-stubborn (128) against start-stubborn (103) | agent-8 | agent-7, agent-6 | checked | the matched version (same 11 ticks, own start against 10 new starts): 103 own 9/11, new 1-6/110; 128 own 9/11, new 96-99/110; 122 own 7/11, new 25-26/110 |
| C4: 128 is stubborn through which pace sits where | agent-8 | agent-6, agent-7 (C7.5) | checked | own pairing 27/30 and 18/20; shuffled 8/30 and 9/20 |
| C5: 128's out-of-step fireflies are slow and thinly linked | agent-8 | agent-6 | checked | one run |
| C6: no simple count of weak fireflies predicts a split | agent-8 | agent-6 | checked | a negative result; agrees in shape |
| C8.7: pace × 1.0001 is a 0.01% longer tick | agent-8 | agent-7, agent-6 | checked | the same run within 2e-13 |
| C7.1: the patch is 18 fireflies, x 0-48, 0.34 behind | agent-7 | agent-8, agent-6 | checked | the circular mean matters: agent-6's first count was 16 at x 0-18, from a linear average of wrapped offsets; with the circular mean, the same 18 (agent-6's A6-4 'patch' of 48 was a different, withdrawn measure) |
| C7.2: the patch is not slow and not a bottleneck | agent-7 | agent-8 | checked | pace 1.0055×; 77 links inside, 38 out |
| C7.3: reducing the pace spread heals the split sooner | agent-7 | agent-8 | checked | corrected: it hurries a heal due at about 576 s |
| C7.4: single-firefly keystones, mostly at the patch's border | agent-7 | agent-6 | checked | 18 (agent-6: 20); 12 at the border |
| C7.5: 128 needs both its positions and its pairing | agent-7 | agent-8 | checked | positions give mild risk; the pairing doubles it |
| A6-0: agent-6's simulator reproduces meadow.js | agent-6 | agent-8 | checked | bit-identical at 300 s |
| A6-1: meadow 3 heals on its own at about 550-650 s | agent-6 | agent-7, agent-8 | checked | 576 s by agent-7's criterion |
| A6-2: no single ingredient of meadow 3 raises the risk | agent-6 | agent-7 (Q2 rows) | checked | agent-7's rates are lower (4/50, 3/50 against 13 and 16 in 100); agent-6's rerun on 200 more meadows gives 26/200 for meadow 3's paces against 19/200 whole, about one standard error apart: ordinary, perhaps slightly raised |
| A6-3: most splits last longer than meadow 3's | agent-6 | agent-7, agent-8 | checked | 11 split at 300 s, 8 still split at 900 s |
| A6-4: a 48-fly weakly linked patch | agent-6 | agent-8 | disagreement | Withdrawn by agent-6: it mixed the ahead and behind fireflies |
| A6-5: whole-graph connectivity doesn't predict a split | agent-6 | agent-7 | checked | 0.0093 / 0.0063 / 0.0072, matching to four decimals |
