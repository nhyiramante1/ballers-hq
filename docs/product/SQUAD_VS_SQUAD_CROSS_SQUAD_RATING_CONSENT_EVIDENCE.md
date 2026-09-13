Ready for consolidated independent High re-review of the corrected runtime; final acceptance remains blocked on the owner-set controlled two-session evidence gate.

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

## Remaining acceptance evidence gate

CV-190 revision 3 requires controlled two-session commit-order cases for opt-out/rating,
block/rating in both directions, and rollback. The current PGlite harness exposes one
connection, so the deterministic post-lock clock witness and source-order guards do not
satisfy that requirement. A new multi-session test facility would change shared harness
architecture and requires its separately approved High review; alternatively, the owner
must explicitly change the evidence gate. This correction does neither silently.

## Persistence and integration

Migration generation was offline and validation used disposable PGlite only. The assigned
base contains migrations through `0018`, so this isolated branch currently carries
`0019_cross_squad_rating_consent`. Item 10 independently owns `0019` and `0020`.
**Expect this migration and its journal/snapshot entry to be regenerated as `0021` after
item 10 lands on the feature line.** Do not resolve the collision by overwriting either
accepted migration.

The ratings-by-squad screen stack currently retains its temporary own-side-only filter.
After this branch is accepted and assembled with that stack, the screen owner must remove
that filter and consume the server capability rather than re-derive the side rule.

## Validation

- Shared, database, web, and mobile scoped TypeScript checks: pass.
- Focused shared, server, mobile, Build-18, and disposable-PGlite suites:
  **11 files / 201 tests passed**.
- Corrected reviewer and rating regression set: **3 files / 54 tests passed**.
- Exact collection parity: **217 files**.
- Diff hygiene: pass.
- Full release suite: not run; the designated reviewer/merger owns that single gate.

## Handoff

Next owner: Codex New or another owner-designated independent reviewer, followed by the owner for the evidence-gate decision.
Required reasoning: High.  
Immediate action: re-review correction `1e81da4` with the complete consent boundary,
including post-lock clock sampling, degraded mock participants, safe defaults, privacy
projection, lock ordering, mutation witnesses, and item-10 composition.
Following-stage blocker: controlled two-session evidence or an explicit owner change to
that gate, then independent High acceptance, item-10 integration, and migration renumbering
to `0021` before feature-line assembly; Build 18 and owner release clearance continue to
block `main`, deployment, and production database work.
