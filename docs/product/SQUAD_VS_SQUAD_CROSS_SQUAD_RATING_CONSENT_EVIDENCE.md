Ready for consolidated independent Medium re-review; the structural serialization evidence is hardened, and the separately owner-held two-session gate is not part of this correction verdict.

# Squad-vs-squad cross-squad rating consent — author evidence

Author: Codex OG, High  
Branch: `codex-og/svs-cross-squad-rating-consent`  
Implementation commit: `29fb40c`  
Review witnesses: `0d81398` (review source `08e726e`)
Correction commit: `1e81da4`
Assigned base: `feature/squad-vs-squad` at `3d65eea`

## Consolidated review correction

Codex New returned two reproduced runtime findings and one remaining evidence gate. Both
runtime findings are corrected together:

1. Production time is sampled again after the potentially waiting participant locks and
   block read, immediately before the authoritative eligibility decision. Explicit test
   clocks remain stable. Both an initial submission and a correction completing at the
   exact deadline now return `rsvp_closed` without adding a rating or event; the +30-second
   pre-deadline control still succeeds.
2. The mock now requires represented profile/account evidence as well as a non-deleted
   identity for both participants. Missing rater profile, missing ratee profile, deleted
   rater identity, and deleted ratee identity all project unavailable and refuse without
   storing a rating.

## Implemented boundary

Cross-side rating is now a private, global choice owned by the player receiving the
rating. An ordinary-match or same-side rating retains its existing eligibility. A
cross-side rating is accepted only when the ratee opted in; either block direction,
a closed window, missing check-in, self-rating, an unavailable account/profile, or an
invalid persisted match side still refuses the write.

The server reads the ratee's preference only after acquiring the same ordered profile
locks used by rating submissions. A consent update locks its profile row before writing,
so a preference change and a rating cannot independently commit against stale consent.
An already accepted rating remains stored after opt-out, while a later correction must
pass current eligibility and is therefore refused.

This serialization argument depends on the repository's current transaction isolation:
neither the shared database client nor `submitRating` configures an isolation level, so
PostgreSQL uses its default **READ COMMITTED** behavior. The consent read deliberately
remains a separate statement after `lockRatingInteraction`; after waiting for a conflicting
profile-row lock, that new statement sees the other transaction's committed preference.
The opt-out transaction locks the same ratee `profiles` row before updating it.

The two possible commit orders therefore have explicit outcomes:

1. **Opt-out first.** The opt-out locks the ratee profile, writes `false`, and commits. A
   concurrent initial rating or correction waits on that same row. Once admitted, its
   separate post-lock consent statement sees `false`, so it refuses without a rating or
   event write.
2. **Rating first.** The rating locks the ratee profile, reads the then-current consent,
   and either refuses or commits its rating and event before releasing the lock. The
   opt-out waits and then writes `false`. A rating accepted in this order precedes the
   withdrawal; no rating commits after that withdrawal.

If the opt-out rolls back, no `false` value becomes committed and the waiting rating sees
the last committed preference. If the rating rolls back, it leaves neither a rating nor
an event, releases the profile lock, and the opt-out can proceed. Under **REPEATABLE READ**
a waiter could instead abort with `40001`; the existing retry boundary handles only
deadlock `40P01`. Any isolation-level change must therefore revisit the retry contract or
the design rather than silently relying on this argument.

The mock API applies the same rule and privacy boundary. The private preference is
returned only on `MyProfile`; public player and roster summaries strip it. The Account
screen exposes the private toggle with the settled disclosure, and the rating screen uses
generic unavailable copy rather than revealing whether an opponent opted out or blocked
the viewer.

## Consent default

The safe default is **off** throughout:

- `profiles.allow_cross_squad_ratings` is `NOT NULL DEFAULT false`;
- an older `MyProfile` payload without the field parses as `false`;
- an omitted mock-fixture preference behaves as `false`;
- the shared rule requires the ratee value to be exactly `true` before admitting a
  cross-side rating; and
- an older match payload without the viewer capability parses it as unavailable.

This preserves the pre-feature behavior: absence never becomes implicit consent.

## Why the capability is server-stated

`MatchPlayer.showAsRatingCandidateToViewer` is a server-stated, viewer-relative
capability rather than a client-side side comparison. Its answer composes facts the
client cannot safely or completely derive: the ratee's private consent, retained account
and profile evidence, bilateral blocks, persisted match-side identity, both check-ins,
and the authoritative rating window. Asking the client to guess its own side was the
defect that started this thread: it advertised an action the server would refuse and
could disclose private relationship state while doing so.

Item 10's `viewerSquadId` does not collide with this field. `viewerSquadId` is durable
read context for selecting a lineup side; `showAsRatingCandidateToViewer` answers one
presentation question for one candidate after the server composes rating eligibility.

## Observed mutation replays

Each production mutation was applied, its focused witnesses were run, and the mutation
was restored before final validation.

| Mutation | Observed failure |
| --- | --- |
| Treat absent consent as allowed | Shared default-refusal witness failed: 1 failure |
| Read the rater's preference instead of the ratee's | Persisted-side, opt-out correction, and mixed-side quorum witnesses failed: 3 failures |
| Ignore a block when projecting an opted-in opponent | Shared, mock, and disposable-database projection witnesses failed: 3 failures |
| Reuse the pre-lock production clock at the final decision | Exact-deadline initial submission and correction witnesses failed: 2 cases; the initial case also exposed the forbidden rating and event writes |
| Ignore represented mock profiles while retaining deletion checks | Missing-rater and missing-ratee profile witnesses failed: 2 cases with capability, refusal, and storage assertions |
| Move the ratee consent read before the participant-profile lock | Rating serialization source guard failed: 1 failure |
| Remove the opt-out transaction's ratee-profile `FOR UPDATE` | Player consent serialization source guard failed: 1 failure |
| Configure rating submission as `REPEATABLE READ` without expanding its retry contract | Isolation-assumption source guard failed: 1 failure |

The lock-order source guards additionally pin consent reads after participant locks and
consent writes after their profile lock. The current PGlite harness is single-connection,
so these guards are not represented as a true two-session PostgreSQL interleaving test.

The accepted CV-189 serialization evidence remains directly relevant and is retained by
exact witness: `keeps the pair lock before every block relation read or write`, `restarts
rating submission after PostgreSQL aborts its transaction for a deadlock`, `refuses a
rating when participants block in either direction: %s`, and `keeps a rating that commits
before a later block in either direction: %s`. Its accepted mutation matrix records one
failure for removing canonical pair sorting, one for moving the block read before the lock,
the behavioral retry failure when removing the `40P01` wrapper, and two failures when
bypassing active-account results. Those are inherited accepted domains, not newly replayed
mutation claims in this correction.

## Separately owner-held evidence gate

CV-190 revision 3 requires controlled two-session commit-order cases for opt-out/rating,
block/rating in both directions, and rollback. The current PGlite harness exposes one
connection, so the deterministic post-lock clock witness and source-order guards do not
satisfy that separate gate. The current board assigns the decision on that gate to the
owner and explicitly says independent re-review must not hold this correction on it. A
new multi-session test facility would change shared harness architecture and still
requires its separately approved High review. This correction does neither silently.

## Persistence and integration

Migration generation was offline and validation used disposable PGlite only. The assigned
base contains migrations through `0018`, so this isolated branch currently carries
`0019_cross_squad_rating_consent`. Item 10 has now landed on the feature line with `0019`
and `0020`. The current board assigns regeneration of this migration and its journal and
snapshot entry as `0021` to the merge seat during integration. This correction does not
pre-empt that ownership or overwrite either accepted migration.

The ratings-by-squad screen stack currently retains its temporary own-side-only filter.
After this branch is accepted and assembled with that stack, the screen owner must remove
that filter and consume the server capability rather than re-derive the side rule.

## Validation

- Shared, database, web, and mobile scoped TypeScript checks: pass.
- Focused shared, server, mobile, Build-18, and disposable-PGlite suites:
  **11 files / 201 tests passed**.
- Corrected reviewer and rating regression set: **3 files / 54 tests passed**.
- Hardened rating/player structural baseline: **2 files / 19 tests passed**.
- Three hardened structural mutations each produced the intended focused failure and were
  restored before final validation.
- Exact collection parity: **217 files**.
- Diff hygiene: pass.
- Full release suite: not run; the designated reviewer/merger owns that single gate.

## Handoff

Next owner: Codex New or another owner-designated independent reviewer, followed by the owner for the evidence-gate decision.
Required reasoning: Medium.
Immediate action: re-review the consolidated corrected branch with the complete consent boundary,
including post-lock clock sampling, degraded mock participants, safe defaults, privacy
projection, explicit READ COMMITTED isolation assumption, lock ordering, mutation
witnesses, and item-10 composition.
Following-stage blocker: independent acceptance and merge-seat regeneration of the
consent migration as `0021`; the owner separately decides the two-session gate, while
Build 18 and owner release clearance continue to block `main`, deployment, and production
database work.
