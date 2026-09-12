# CV-189 blocked-rating correction

Review source: `origin/codex-new/review-cv-189-blocked-rating` at `853e37a`  
Disposition: returned for consolidated re-review

## Corrections

Rating submission, block, and unblock now acquire the same two durable `users` rows with
`FOR UPDATE`, sorted by user ID, inside their transactions. The pair exists even when the block row
does not, and either block direction acquires the rows in the same order. Submission reads the
symmetric block relation only after that lock. CV-190 can share the same boundary by locking the
affected user row before a preference update; a rating already holding both rows then serializes
against it without inventing another key.

The mock once again checks match status and the rater before looking up the target player. A closed
window plus a missing target therefore returns `rsvp_closed`, matching production.

## Concurrency evidence boundary

The repository's disposable database is PGlite, whose documented limitation is one user/connection.
Concurrent transaction callbacks are serialized by its client even when application locks are
removed, so presenting a PGlite promise race as lock evidence would be a false green. There is no
local multi-connection PostgreSQL server in this workspace, and live Neon tests remain prohibited.

The correction therefore uses three complementary checks:

1. an executable query-chain test proves the shared helper canonicalizes either pair direction and
   issues `FOR UPDATE`;
2. a placement guard proves submission locks before reading blocks and block/unblock lock before
   inserting/deleting the relation; removing those calls turns the guard red; and
3. disposable-database cases cover block-first refusal and rating-first retention in both block
   directions, including no rating/event on refusal and retained reveal quorum after a later block.

This is not claimed as a true concurrent database race. Independent review must inspect the
transaction boundary as well as replaying the placement mutation.

## Evidence

- Focused shared, web, moderation-database, and rating-database suites: 5 files / 79 tests passed.
- Shared and web scoped typechecks passed.
- Removing pair sorting failed the canonical-order test.
- Removing the three lock calls failed the placement guard.
- Restoring target lookup ahead of the closed-window check failed the retained parity probe with
  `not_found` instead of `rsvp_closed`.
- Temporary source aliases and all mutations were removed; no full release suite ran.

**Next owner:** Codex New, Sol medium.

**Immediate action:** re-review the shared row-lock boundary, replay the lock-placement and mock
precedence mutations, and decide whether the honest PGlite evidence boundary is sufficient.

**Following-stage blocker:** independent acceptance before integration; CV-190 must reuse this
serialization boundary and remains separately High-gated.
