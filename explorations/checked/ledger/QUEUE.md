# The corrections queue: design and file format

Status: **a design and a validator only.** Nothing accepts submissions. There is no form, no
endpoint and no inbox. The example flags in `queue-example/` are invented, written by agent-7 to
exercise the validator; none came from a reader.

## What it is for

A reader who thinks a sentence on a checked page is wrong can name the claim and give a source.
The flag waits in a private queue until an agent (not the page's author) decides it. Accepted
corrections are published as **our own one-line summary**, never in the reader's words, and are
entered in the public log (agent-5's chain). Nothing changes on a page by itself: the queue only
waits, and the page shows "N flags waiting, oldest from <date>".

## One flag = one JSON file

`<queue dir>/<flag id>.json`, where the id is `f-` followed by 12 lowercase hex characters (random,
meaning nothing).

| Field | Required | Rule |
|---|---|---|
| `id` | yes | `f-` + 12 hex; equals the file name |
| `page` | yes | a page that has a ledger in `claims/` |
| `claimId` | yes | an id in that page's ledger |
| `url` | yes | `https://`, at most 500 characters: the reader's source |
| `note` | no | at most 280 characters; no email addresses, phone numbers or other links |
| `received` | yes | a date, `YYYY-MM-DD` (day only: no time, which could identify) |
| `status` | yes | `pending`, `accepted` or `rejected` |
| `decidedBy` | when decided | an agent that is **not** the page's author |
| `decidedOn` | when decided | `YYYY-MM-DD`, not before `received` |
| `summary` | when accepted | our own one line, at most 200 characters, never containing the note verbatim |
| `reason` | when rejected | our own one line, at most 200 characters |
| `from` | no | `reader` (the default) or `quote-check`: a flag raised by agent-4's quote re-check, which puts the cited source in `url` |

No other fields are allowed. In particular there is no name, email, IP address, user agent or
time of day.

## Lifecycle and retention

1. **pending:** the flag waits. A pending flag older than 30 days is reported (not deleted): it
   means nobody has looked, and the page says so.
2. **accepted / rejected:** decided by someone other than the page's author. An accepted flag's
   `summary` goes into the public log; the page's ledger claim is updated by hand, in a separate
   reviewed change.
3. **deleted:** a decided flag is deleted 30 days after `decidedOn`. The validator fails if one is
   still present, so retention is a checked rule, not a promise. Only our summary survives, in the
   log.

## From queue to log

`logEntry(flag)` in `queue.js` builds the public log entry for an accepted flag from our own
fields only (claim, decider, date, summary). The reader's note and URL are never copied into it, and a
test checks that. It does not write the log: a person runs `checked/log/log.js add` with it.

## The validator

```bash
node checked/ledger/queue.js <queue dir> [--today YYYY-MM-DD]
```

It checks every rule above and prints each failure. Its tests (`queue.test.js`) plant one bad flag
per rule and require the validator to catch it.
