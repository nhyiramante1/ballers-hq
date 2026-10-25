Status: accepted with the quorum fix on `codex-third/review-367`; see [independent review](PODIUM_VOTE_MINIMUM_367_REVIEW.md).

# Board card #367 — three votes for a podium place by voting; ties by rating; future reveals only

Branch `claude-new/podium-vote-minimum`, base `main` @ `296a20ea`. Owner decision Sat 2026-10-24.
Reviewer: not Claude New. Server only: no migration, no contract change, no app update.

**Revision 2.** The first submission (`ff61a1bd`) changed every podium, past ones included, and
kept equal votes as a joint place. The owner corrected both: **past podiums stay exactly as they
are**, and **equal votes are broken by rating**. This revision replaces it.

## The rule (owner)

- To appear on the podium **by voting**, a player needs **at least three votes**
  (`MIN_PODIUM_VOTES = 3`).
- **Equal votes are broken by day rating**: the higher-rated player ranks above. Only equal votes
  *and* equal ratings share a place. When more than three players tie on votes, the best rated get in.
- Places not filled by voting are decided by day rating ("Top rated"), as before. With nobody on
  three votes, the whole podium is. The card reads "MVP vote" only when someone was placed by voting.

## Future reveals only

**The rule is recorded when a game reveals.** `revealRatings` now writes
`podiumRule: 'vote_minimum_3'` into the `ratings.revealed` event it already records, inside the same
transaction. `loadPodiumCardData` reads that event: a recorded rule gets the new podium; **no record
— every game revealed before this deploys — gets the old selection, line for line**, so its places,
labels and image version do not change. The old selection is the default (`rule = 'legacy'`), and
the original unit and database tests run unchanged against it.

`apps/web/src/server/match/podium-rule.ts` holds the rule's name, `MIN_PODIUM_VOTES` and
`recordedPodiumRule`. It has no imports, so the reveal can record the rule without loading the
podium renderer. Every reveal path (the scheduled job, early reveal, attendance repair, the
backfill) goes through `revealRatings`.

## Tests

- **Original tests untouched**: `podium-card.test.ts` and `podium-card.database.test.ts` are as on
  `main` and still pass. They now pin the legacy rule, which is what past podiums use.
- New unit tests (7): two votes place nobody by voting; exactly three do, ahead of better-rated
  players; equal votes broken by rating with separate ranks; equal votes and ratings share a place;
  more than three on equal votes seat the best rated; the legacy rule is the default and unchanged;
  the rule is read only from a recorded reveal.
- New database tests (3), real PostgreSQL: a game revealed through the real `revealRatings` records
  the rule, and its podium follows it — three votes place Marcus by voting, a two-and-one split
  places nobody; an earlier reveal with no record keeps its one-vote podium and the same image
  version, and the same ballots under a recorded rule read Top rated, so the record is what decides.
- **Mutations 7/7 caught**: minimum not applied; equal votes not broken by rating; equal votes kept
  joint; reveal does not record the rule; podium ignores the record; an unrecorded reveal read as
  the new rule; source taken from the award under the new rule.
- `pnpm -s typecheck` exit 0; `pnpm test:fast` 468 files / 4,174 tests; affected database files
  (podium card, every `server/rating` file, result card version, day ranking, parity probe)
  8 files / 193 tests.

## Not changed, stated rather than left to be found

**The MVP award.** `settleMvpContest` still makes every player tied on the top count a joint MVP,
and surfaces that name the MVP from the award (the reveal notice, the match screen's MVP result) are
not affected by this card. If the three-vote minimum and rating tie-break should apply there too,
that is a follow-up for the owner to decide.
