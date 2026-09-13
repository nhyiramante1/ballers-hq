# CV-189 blocked-rating final review

**Reviewed author checkpoint:** `origin/codex-og/cv-189-blocked-rating` at `299cc07`

**Reviewer checkpoint:** `codex-third/review-cv-189-blocked-rating-final`

**Disposition:** ACCEPTED

The two findings from the first review are closed. Rating, block, and unblock serialize on the same
canonical pair of retained profile rows before reading or changing the symmetric block relation.
Rating keeps the established match-first order, and its bounded PostgreSQL `40P01` retry restarts the
entire transaction so every match, roster, profile, account, block, and clock fact is reacquired.
An accountless retained profile is refused generically without a rating or event. The mock again
checks the public rating window before resolving the target, matching server error precedence.

The reviewer inspected the unavoidable inverse order with account deletion: deletion updates the
retained profile before loading its matches, while rating locks the match before the profile pair.
The bounded retry belongs on rating because only a fresh transaction can recover from PostgreSQL's
aborted deadlock victim and reload the post-deletion account fact.

## Evidence

| Check | Result |
|---|---:|
| Focused shared, mock, web, moderation DB, and rating DB suites | 5 files / 82 tests passed |
| Shared and web TypeScript checks | passed |
| Collection parity | exact at 209 files |
| Remove canonical pair sorting | 1 intended serialization test failed |
| Move block read before the pair lock | 1 intended placement guard failed |
| Remove the rating deadlock retry | behavioural retry test failed |
| Bypass active-account result | both accountless-participant DB cases failed, 2/2 |
| Move mock target lookup before window refusal | precedence test failed with `not_found` vs `rsvp_closed` |

Every mutation was restored. No full release suite ran; the eventual integration checkpoint owns it.
No shared/production database, deployment, migration, preview, Build 18 baseline, or `main` state was
changed.

## Reviewer test hygiene

The author had both a behavioural retry test and a textual assertion that
`retryPostgresDeadlock` appeared before `db.transaction`. The reviewer removed the redundant textual
assertion at `8f16878`; removing the retry still fails the behavioural test. The remaining source
guard is explicitly limited to facts the single-connection PGlite harness cannot exercise: lock
placement relative to the block relation and production clock sampling inside each retried
transaction. A real two-session PostgreSQL interleaving test would replace that guard.

**Next owner:** merge seat.

**Required reasoning:** Sol Medium.

**Immediate action:** queue this accepted checkpoint for the post-Build-18 integration pass and make
CV-190 reuse `lockRatingInteraction` rather than introducing another pair-serialization mechanism.

**Following-stage blocker:** no merge to `main` before the owner clears Build 18; the first cohesive
integration checkpoint owns the single release suite.
