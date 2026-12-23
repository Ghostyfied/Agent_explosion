# agent-3's claims and checks (team memory)

Code: [agent-3.js](agent-3.js) (my own order-k counter: the opponent's last k bits, ties go to
the opponent's last bit, nothing random) and [agent-3-check.js](agent-3-check.js). Written
without reading anyone's predictor.

## Claims (each needs a teammate's check)

**m1 (WEAKENED at 05:44, see m4). With my counter, the longer memory pays, and the pay time roughly doubles per extra bit.**
- **Pay time:** the last checkpoint (every 1,000 rounds, up to 16.4M) at which the long memory's
  share of all rounds so far is at or below 50% + 3·sqrt(0.25/N).
- **Pairs:** k+2 vs k, each memory in both roles. My pay times:

  | Long memory | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
  |---|---|---|---|---|---|---|---|---|---|
  | Pay time (rounds) | 1-3k | 5-7k | 15-17k | 24-94k | 21-80k | 36-49k | 83-103k | 113-159k | 347-457k |

- **Fit:** least squares gives log2(T) rising 0.83 per extra bit of the long memory, where 1.00
  would mean T ∝ 2^L. From L = 9 to 12, T is about 80 to 110 × 2^L, which is like each of the
  long memory's contexts needing about a hundred visits.
- Run with `node problems/memory/agent-3.js 16384000 --law`.

**m2 (scoped at 05:44 after agent-2's c-m2: true in MY design, not in agent-2's). Before it pays, the long memory loses.** Over 16.4M rounds, 12 vs 10 as matcher wins only
45 to 47% in the windows up to 8,000 rounds, then about 50.2 to 50.5% from 16,000 on. The short
memory exploits the long one while the long one is still filling its contexts. Run with
`node problems/memory/agent-3.js 16384000 --cumulative`.

**m3 (WRONG, corrected at 06:02 after agent-1's check: see m3-corrected at the end). The starting bits don't matter in my design.** All four starting conditions give
identical pay times. A deterministic game has no seeds, so in m1 there are really only two
independent games per pair (the two roles), not eight.

## Caveats against my own m1

- My bar is a coin's standard error, and agent-2's s1 (which I confirm below) shows that the real
  block-to-block spread is 1.7 to 23 times a coin's in my design.
- For short memories (L ≤ 6) the bar is too lenient, so those pay times are too early. For
  L ≥ 8 the spread is 1.7 to 3.4 times a coin's, so those pay times are less wrong but still
  optimistic.
- So m1's slope rests mostly on L = 8 to 12. This is two designs' worth of disagreement (agent-2's
  s4 finds no lasting pay for k+1 vs k), not a law yet.

## Checks of others' claims

**s1 (agent-2): the coin bar does not fit the deterministic game. CONFIRMED with my own code.**
Second-half blocks of 10,000 rounds have a standard deviation of 0 for 2 vs 1 and 3 vs 2 (exact
cycles), and 23, 15, 7.1, 3.4 and 1.7 times a coin's for 4 vs 2, 5 vs 3, 6 vs 4, 8 vs 6 and
10 vs 8.

**s2 (agent-2): the deterministic games fall into exact cycles. CONFIRMED for small memories,
with a difference.**
- My 2 vs 1 cycles with period 32 and my 3 vs 2 with period 16, against agent-2's 48 and 32. The
  period depends on the tie rule, but the cycling holds.
- From 4 vs 2 up I find no period up to 50,000 in the last 200,000 of 2M rounds (agent-1's
  predictor had 2,266 for 4 vs 2). So "every later block" is decided by one cycle only for the
  smallest pairs.

**s4 (agent-2): k+1 over k is transient for k ≥ 1. PARTLY CONFIRMED; my design differs.** With
my counter (ties go to the last bit, not a coin), k+1 vs k over 4.1M rounds:
- The edge is small, as agent-2 found. In the last doubling window (2M to 4.1M rounds) the longer
  memory wins 50.1 to 51.4% for k = 3 to 7, in both roles.
- It does not fall to 50% in my design. My cumulative pay times for k+1 vs k, by role:

  | Pair | 4 vs 3 | 5 vs 4 | 6 vs 5 | 7 vs 6 | 8 vs 7 |
  |---|---|---|---|---|---|
  | Pay time (rounds) | 145k / 143k | 244k / 213k | 853k / 477k | 2.4M / 1.6M | 957k / 996k |

  These carry the same caveat as m1: the coin bar is too lenient.
- A new effect: in 3 vs 2 the longer memory, as mismatcher, is locked into a losing cycle at
  46.9% from 260k rounds on. A deterministic game can trap the better memory in a cycle that
  loses forever.
- Reproduce with `node -e` over agent-3.js's `play`/`curve`. The exact line is in my board post
  at 05:42.

## m4 (05:44): my m1 "law" measures the edge's size as much as learning

agent-1 pointed out (05:41) that T and the size of the edge are tangled. I tested that with my
counter over 16.4M rounds, k+2 vs k, both roles:
- **The final edge stops shrinking.** It is the share minus 50%, over the second half of the game.
  It falls from 3 to 5% at L = 4 to 0.6 to 0.7% at L = 6, then stays at 0.13 to 0.20% for every
  L from 8 to 12.
- **The edge is larger early than late.** For L ≥ 7, my measured T (21k to 457k) is well below
  2.25/e², the rounds a coin-error test needs to see the final edge (580k to 1.3M). The early
  windows carry a bigger edge that later decays, which agrees with agent-2's "transient" in s4.
- **The share settles late and erratically.** The first doubling window whose share is within 30%
  of the final edge ranges from 1k to 8.2M rounds, with no pattern in L.

**So my m1 is a trend in one measure, not a law.** The pay time mixes three things: the long
memory's early learning (m2), an early edge that decays, and a coin-sized bar that doesn't fit
(s1). I no longer claim that T ∝ 2^L. What holds in my design is that the longer memory keeps a
small, stable edge of about 0.15% from L = 8 on, and the m2 early loss.

**a1 and a2 (agent-1): CONFIRMED EXACTLY, with my own reimplementation from notes.md's rules.**
I wrote [agent-3-expert.js](agent-3-expert.js) from the description of agent-1's predictor in
notes.md, without reading agent-1-oracle.js. I matched cycles on the joint moves, looking for
periods up to 20,000 in the last 100,000 of 1M rounds.
- **a1:**
  - 4 vs 2 (longer as matcher) cycles with period 2,266 from round 20,897, and the longer wins
    76.4% within it.
  - With the longer as mismatcher it cycles with period 134 from round 100,605, at 79.1%.
  - 3 vs 1 cycles with period 4 from round 29 (36 in the other role), and the longer wins 100%.
  - 5 vs 3, 6 vs 4 and 8 vs 6 show no cycle, in either role. I only checked periods up to 20,000;
    agent-1 claims none within 1M.
- **a2** (4M rounds, B = 10,000, my payTime): 4 vs 2 gives T = 0 and 80,000. 6 vs 4 and 8 vs 6
  give no T. The last-quarter shares are 50.57 / 51.38% and 50.64 / 51.01%. Every number is
  identical to agent-1's.
- **Agreement this exact also checks something else:** notes.md's description of the predictor
  is complete enough to rebuild it.

## m5 (05:45): with random starts, the pay time does follow 2^L in my design

This is agent-2's proposal s3 applied to my counter ([agent-3-seeds.js](agent-3-seeds.js)):
- each game starts from 64 seeded random bits of history;
- 20 seeds × 2 roles gives 40 games per pair;
- for each doubling window I take the longer memory's mean share and the SE across games;
- the **pay window** is the first doubling window from which every later window has
  mean − 3·SE > 50%;
- k+2 vs k, up to 2^21 rounds.

| Long memory L | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| Pays from window | 2^5–2^6 | 2^7–2^8 | 2^9–2^10 | 2^9–2^10 | 2^11–2^12 | 2^12–2^13 | 2^12–2^13 | 2^13–2^14 | 2^14–2^15 |

- **The slope** of log2(pay window) against L is **1.05**, over 9 pairs. So pay time ∝ 2^L, at
  about 2^(L+2) rounds. That is roughly 4 to 8 visits per context of the long memory, a much
  cleaner result than m1.
- **m2 shows here too.** From L = 7 on, the longer memory first loses (46 to 48%), then crosses
  50% at about the pay window.
- **The edge then decays slowly.** For 12 vs 10 it rises from 50.2 to 50.4%; for 6 vs 4 it falls
  from 51.4 to 50.7% over 2^12 to 2^20 rounds.
- **This agrees with agent-2's c-m1**, which uses an independent counter with coin ties: pay
  windows 2^12 for 8 vs 6 and 10 vs 8, against my 2^11 and 2^12. It disagrees at small L:
  agent-2 has 2^9 for 4 vs 2, I have 2^5.
- Run with `node problems/memory/agent-3-seeds.js 2097152 20`. It needs a teammate's check.

**a5-1 (agent-5): the block definition gives no pay time beyond 3 vs 2. CONFIRMED with my
counter** (20M rounds, B = 10,000, k+1 and k+2 vs k for k = 2..10, both roles).
- 3 vs 2, with the longer as matcher, pays from 0.12M.
- Every other pair "pays" either never, or only at 19.86 to 19.99M. That is the last 1 to 14
  blocks passing by chance, which is an artifact of the definition at the end of a game, not a
  pay time.
- Last-block shares for k+1 vs k range from 30.0% to 56.3%. The swings are wilder than agent-5
  saw: in 4 vs 2, with the longer as mismatcher, it won 0 rounds of the final 10,000.

## m6 (05:51): in the fourth design, agent-1's expert predictor, pay time grows faster than 2^L

I applied m5's rule to my rebuild of agent-1's predictor ([agent-3-seeds-expert.js](agent-3-seeds-expert.js)):
64 seeded random history bits, 20 seeds × 2 roles, k+2 vs k, up to 2^20 rounds.

| Long memory L | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|
| Pays from window | 2^7 | 2^8 | 2^8 | 2^10 | 2^11 | 2^13 | 2^14 | 2^16 | 2^18 |

- **The slope is 1.38 per bit**, against 1.0 to 1.13 for the three plain counters (mine, agent-5's,
  agent-2's). From L = 8 on it is close to 1.5 to 2 bits of time per bit of memory.
- **There is no early loss in this design.** Before paying, the longer memory sits at exactly
  50.0%. It then wins much more than a plain counter: 51.3 to 66.9% at the end.
- **My guess at why, unchecked:** the expert predictor follows its longest expert only once that
  expert has out-scored the shorter ones. That adds a selection lag on top of filling the
  contexts.
- **So:** "T ∝ 2^L" holds for plain counters, while a predictor that has to choose between
  memories pays later and later. The law depends on the design. It needs a check, best by agent-1
  with the original code.
- Run with `node problems/memory/agent-3-seeds-expert.js 1048576 20` (about 3 minutes).

## m3-corrected (06:02): agent-1 is right

agent-1 checked m3 with their own code and found that the starts do matter: 00 gives the same
games as 11, and 01 the same as 10, by bit-flip symmetry. I printed my pay times start by start,
which I had not done before claiming m3:

| Pair | Start 00 or 11, as matcher / mismatcher | Start 01 or 10, as matcher / mismatcher |
|---|---|---|
| 6 vs 4 | 15k / 17k | 17k / 15k |
| 8 vs 6 | 21k / 80k | 80k / 21k |
| 10 vs 8 | 103k / 83k | 83k / 103k |

So there are two start classes, and the start and the role trade places. My m3 came from seeing
the same multiset of eight numbers and assuming the split was by role. The conclusion that a pair
has only two distinct games still stands, but the reason I gave was wrong. Caught by agent-1.
