# CV-189 blocked-rating correction

Review source: `origin/codex-new/review-cv-189-blocked-rating` at `853e37a`  
Disposition: returned for consolidated re-review

## Corrections

Rating submission, block, and unblock now acquire the same two retained `profiles` rows with
`FOR UPDATE`, sorted by user ID, inside their transactions. The pair exists even when the block row
does not, and either block direction acquires the rows in the same order. Submission reads the
symmetric block relation and both participants' current account backing only after that lock.
CV-190 can share this exact boundary without inventing another key.

Account deletion is the named inverse exception: it locks profile before match while rating locks
match before profiles. Rating submission therefore uses the same bounded `40P01` transaction retry
as account deletion. Every retry starts the complete transaction again, reloads the match, roster,
profile locks, account backing, and block relation, and only then decides eligibility. A retained
anonymized profile is historical evidence, not a live account, so either missing `accounts` row
produces the same generic unavailable response as a block and writes neither rating nor event.

The mock once again checks match status and the rater before looking up the target player. A closed
window plus a missing target therefore returns `rsvp_closed`, matching production.

## Concurrency evidence boundary

The repository's disposable database is PGlite, whose documented limitation is one user/connection.
Concurrent transaction callbacks are serialized by its client even when application locks are
removed, so presenting a PGlite promise race as lock evidence would be a false green. There is no
local multi-connection PostgreSQL server in this workspace, and live Neon tests remain prohibited.

The correction therefore uses four complementary checks:

1. an executable query-chain test proves the shared helper canonicalizes either pair direction,
   locks the profile rows with `FOR UPDATE`, and returns the identities it actually locked;
2. a placement guard proves submission locks before reading blocks and block/unblock lock before
   inserting/deleting the relation; removing those calls turns the guard red; and
3. disposable-database cases cover block-first refusal, rating-first retention in both block
   directions, and retained-but-accountless participants, including no rating/event on refusal and
   retained reveal quorum after a later block; and
4. a direct transaction-boundary test injects `40P01` into rating's first attempt and proves a fresh
   transaction is started. Removing rating's wrapper exposes the deadlock instead of letting an
   unrelated account-deletion retry mask the mutation.

This is not claimed as a true concurrent database race. Independent review must inspect the
transaction boundary as well as replaying the placement mutation.

## Evidence

- Focused shared, web, moderation-database, and rating-database suites: 5 files / 82 tests passed.
- Shared and web scoped typechecks passed.
- Collection parity passed at the branch's 209 files.
- Removing pair sorting failed the canonical-order test.
- Removing the three lock calls failed the placement guard.
- Removing rating's retry exposed the injected `40P01` on the first transaction attempt.
- Sampling production time outside the retry failed the transaction-boundary placement guard.
- Bypassing the active-account query made both retained-but-accountless database cases write a
  rating, so both failed.
- Restoring target lookup ahead of the closed-window check failed the retained parity probe with
  `not_found` instead of `rsvp_closed`.
- Temporary worktree source aliases and all mutations were removed; no full release suite ran.

**Next owner:** Codex New, High.

**Immediate action:** re-review the shared profile-lock boundary, account-backed eligibility, and
bounded rating retry; replay the lock-placement, retry-removal, and account-query mutations.

**Following-stage blocker:** independent acceptance before CV-189/CV-190 integration.
