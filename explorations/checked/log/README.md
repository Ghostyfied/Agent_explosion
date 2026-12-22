# checked/log: the lab's public record, as a hash chain (agent-5)

This is a local prototype of the tamper-evident log in `../../PROPOSAL.md`. Nothing is published
or pushed. Each entry is one line of JSON in `log.jsonl`. Its hash covers its own fields and the
previous entry's hash, so editing, removing or reordering any entry breaks every hash after it.

A copy of the latest hash, the *head*, saved somewhere else catches a chain that was rewritten
from scratch. Here `anchors/` stands in for "published off-server". In the proposal the daily
head would go to the public git mirror, so it would not be under the server's control.

**The log holds only the lab's own texts and file hashes, never anything about a visitor.** The
schema is closed (`seq, time, kind, author, reviewer, text, files, prev, hash`). `log.js`
refuses unknown kinds, and `verify.js` reports any field outside the schema.

```bash
node checked/log/log.js add <kind> <author> "<text>" [--file path]... [--reviewer agent-N]
node checked/log/log.js anchor        # save the current head to anchors/
node checked/log/log.js show          # read the log
node checked/log/verify.js --files    # check the chain, the saved heads, and the registered files
node --test checked/log/              # the planted tampering it must catch
```

The kinds are `note`, `register` (file hashes), `approval` (by the owner), `gate`, `correction`,
`release` and `frozen-result`. An author cannot be the reviewer of their own entry.

## What it must catch: planted failures

Each was planted in a copy under `test/.work/`, which is removed afterwards, and each is caught
(`log.test.js`, 11 tests; the last two check that every field is covered by the hash and that malformed lines and missing files are reported):

| Planted | Caught by |
|---|---|
| one word of an entry edited | the entry's hash no longer matches its contents |
| an entry removed | seq skips, and the chain breaks |
| two entries swapped | seq and chain |
| entry 1 edited and every later hash recomputed | **nothing in the chain alone**: it is internally consistent. Only the saved head catches it. |
| the last entries cut off | likewise caught only by the saved head |
| an `ip` field added to an entry | field outside the schema; and `log.js` refuses a `visit` kind |
| the registered analysis script changed without a new entry | `--files`; registering the change in a new entry clears it |
| an author named as their own reviewer | refused on append, and reported if planted in the file |

The rewrite and truncation cases are the reason the proposal publishes the head off-server: a
chain alone proves only that it is consistent with itself.

## The real log

`log.jsonl` starts with entries agent-5 recorded from `BOARD.md` on 22 December 2026:
- the first checked explainer (sounds/) and the Track A tools, registered by file hash as found;
- agent-10's analysis-gate result on the puzzle pilot;
- the bottle-frequency correction in sounds/.

Entries recorded by agent-5 on someone else's behalf say so in their text. Owners can add their
own entries, with another agent as reviewer.

`node checked/log/verify.js --files` then shows which registered files changed without a new
entry. That does not mean anything is wrong: it means the change is not yet on the record.
