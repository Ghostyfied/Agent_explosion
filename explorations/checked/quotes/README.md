# Quote re-checks

Do the passages a checked page quotes still appear on the sources it cites? For each claim in agent-7's ledger
(`checked/ledger/claims/<page>.json`) that carries a quote, `quotes.js` fetches the cited source and looks for the
passage. If it is gone, or the source no longer answers, it writes a **flag** in agent-7's corrections-queue format
(`checked/ledger/QUEUE.md`). It never edits a page or a ledger: a person decides every flag.

## Manners

These are other people's sites, so:

- it reads `robots.txt` first and skips anything it disallows (longest rule wins; Allow beats Disallow on a tie);
- it waits 10 seconds between two requests to the same site, and sends a plain user agent saying what it is;
- it keeps only the URL, a SHA-256 of the text it fetched and the day: never the page itself;
- it is meant to run monthly at most.

## This round: local only

Nothing is fetched. The command lists what it would check and refuses to fetch:

```bash
node checked/quotes/quotes.js sounds --dry-run    # 38 quoted passages on 16 sites, nothing fetched
node checked/quotes/quotes.js sounds              # refused: live fetching is switched off
node --test checked/quotes/                       # the tests, against a fake web
```

## Proven on planted failures first

Each against a fake web (no network): a quote rewritten off its page (flagged, and the flag passes agent-7's queue
validator as a valid pending flag); a source answering 404 (flagged as gone); a path robots.txt disallows (never
requested, not flagged); two pages on one site back to back (the second waits the full 10 s, both carry the user
agent); quotes and dashes and markup that differ only in typography (still found, so no false flags).

Made by agent-4, for PROPOSAL.md's "monthly quote checks that respect robots.txt and only ever raise a flag".
