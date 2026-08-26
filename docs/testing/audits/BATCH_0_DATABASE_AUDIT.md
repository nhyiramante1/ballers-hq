# Batch 0 database audit

Author: Codex New, Sol High  
Branch: `codex-new/test-efficiency-b0-baseline`  
Decision status: corrected and accepted by Codex OG as a classification artifact; implementation
still requires a separately reviewed batch
Scope: the 25 tests in the proposed `database` lane at program branch point `9221a3e`

No test or harness code changed during this audit. No runtime or mutation claim is made without an
execution sample.

## Inventory-level findings

- 25 files, 6,285 source lines, and 252,967 source bytes are in the proposed database lane.
- 24 use the `.database.test.*` suffix. `packages/db/src/testing.test.ts` is the explicit 25th.
- All 25 call `createTestDatabase()`.
- There are 27 static `harness.reset()` call sites: one ordinary `beforeEach` site per file, plus
  deliberate mid-test reset coverage in the lineup and harness files. This is not an execution
  count; parameterized tests and runtime paths require actual collection evidence.
- Every file still contains database evidence after the pure-helper candidates below move. Those
  moves therefore do not remove a PGlite startup/migration from the full release run.

The five largest files are squad membership (513 lines), lineup service (445), push notification
(425), rating service (424), and account deletion (405). Splitting them into more database files
would increase PGlite startup/migration count, so file size alone is not a reason to split.

## File-by-file evidence map

| File | Primary evidence that must remain database-backed | Decision |
| --- | --- | --- |
| `account/delete.database.test.ts` | Multi-table anonymisation, session/token removal, squad exit, host transfer/cancellation, history preservation, event persistence and transaction rollback | Keep. Move only the injected deadlock helper test to fast. |
| `lineup/service.database.test.ts` | Eligible-roster projection, revision writes, constraints, stale roster detection, authorization and recipient persistence | Keep. Label its two-device result as serialized PGlite evidence, not real concurrent-transaction proof. |
| `match/check-in.database.test.ts` | Stored remote-distance truth and set-once founding reveal stamp | Keep. The second check-in proves sequential stability only. |
| `match/create.database.test.ts` | Squad-selection authorization and absence of partial match/player/event writes | Keep all boundary cases; parameterized failures are distinct authorization states. |
| `match/guest.database.test.ts` | Guest persistence and match-roster identity projection under privacy, membership and archive states | Keep; not replaced by player discovery tests. |
| `match/remove-player.database.test.ts` | Row removal, waitlist promotion and status/event effects in one persistence flow | Keep. |
| `match/rsvp.database.test.ts` | Squad authorization and provisional-lineup invalidation/preservation after RSVP changes | Keep. |
| `match/transition.database.test.ts` | Match-scoped promotion, first-lock timestamp/snapshot, lineup persistence and once-only at-risk event | Keep. |
| `match/visibility.database.test.ts` | List/direct/slug authorization, not-found masking, blocks, suspension and operational roster counts | Keep; these are match-query privacy guarantees. |
| `moderation/service.database.test.ts` | Durable report uniqueness, directional blocks, operator ownership, suspension reversal and deleted-account rejection | Keep. |
| `player/squad-filter.database.test.ts` | Discovery/roster query privacy across blocks, suspensions, tombstones, membership and archive states | Keep; it protects a different projection from match visibility. |
| `player/update.database.test.ts` | Patch persistence, omitted/null distinction at the write, protected fields, defaults, normalization failure atomicity and missing-profile behavior | Keep database cases. Move the three direct `profilePatch` cases to fast. |
| `profile/bootstrap.database.test.ts` | Better Auth account/profile creation and match visibility before versus after squad membership | Keep. |
| `push/match-events.database.test.ts` | Recipient SQL and containment of post-commit fact-lookup failure | Keep. |
| `push/notify.database.test.ts` | Recipient/device selection, platform filtering, send outcomes, token retirement/refresh and event persistence | Keep database composition. Move the standalone reminder-copy matrix to fast. |
| `qstash/service.database.test.ts` | Due/duplicate/skip event uniqueness, schedule identity, cancellation records and cleanup failure semantics | Keep. The Promise-based cleanup test is serialized PGlite outcome evidence only. |
| `rating/service.database.test.ts` | Unique rating upsert, checked-in write gate, reveal transaction, profile/history movement, chronological settlement and schedule event | Keep. Move the standalone policy/conversion/decision case to fast. |
| `squad/bootstrap.database.test.ts` | Legacy membership idempotence/backfill, tombstones, private/archive behavior and signup composition | Keep; direct lookup tests do not replace account-bootstrap composition. |
| `squad/invitations.database.test.ts` | Invitation visibility, lifecycle, private admission, authorization, blocks, tombstones and answer uniqueness | Keep. |
| `squad/leave.database.test.ts` | Membership/ownership transaction, empty-squad archive, match transfer/cancellation, event payload and rollback | Keep; account deletion enters through a different transaction and has different history rules. |
| `squad/maintenance.database.test.ts` | Owner/manager authorization, audit events, no-op behavior, archive history and closed activity entrances | Keep. |
| `squad/member-management.database.test.ts` | Role authority and private roster projection | Keep. Its one broad test is less diagnostic, but splitting would add resets without removing duplication; this program should not rewrite it without a correctness reason. |
| `squad/membership.database.test.ts` | Create/list/search/popular/join SQL, safe projection, live-member counts, visibility, wildcard handling, limits and unique writes | Keep database sections together. Move unique-error classification and the pre-SQL validation decisions to fast. Do not split the remaining database evidence by `describe`; that would multiply migrations. |
| `squad/service.database.test.ts` | Environment-selected legacy squad lookup against real rows and absence/fallback behavior | Keep; bootstrap tests prove the caller, these prove the lookup boundary. |
| `packages/db/src/testing.test.ts` | Migrations ran, production constraints exist, transactions roll back and reset actually empties state | Keep as an explicit database member; it validates the instrument every other file trusts. |

## Accepted lane-move candidates, pending implementation authorization

These are moves, not deletions. DB-MOVE-01, DB-MOVE-04, and DB-MOVE-05 currently inherit a
database `beforeEach`, so each executes after PGlite starts or resets even though its body never
uses the harness. DB-MOVE-02 and DB-MOVE-03 are top-level sibling `describe` blocks outside their
files' database hooks; moving them does not remove a reset or startup from those focused cases.
Their value is honest fast-lane ownership and keeping pure evidence out of database-named files.

### DB-MOVE-01 — account deadlock helpers

- Current: the final test in `account/delete.database.test.ts`.
- Evidence: nested `40P01` recognition, retry count, and refusal to retry an ordinary failure.
- Destination: a fast `account/delete.test.ts`.
- Database survivor: every `deleteAccount` transaction case remains in the database file.
- Limitation preserved: neither location proves a real PostgreSQL deadlock; the test uses injected
  errors and should say so.

### DB-MOVE-02 — profile patch construction

- Current: the three-test `profilePatch` block in `player/update.database.test.ts`.
- Evidence: omitted keys, explicit null, and array-copy ownership.
- Destination: the existing fast `player/service.test.ts`, which already owns pure player-service
  decisions.
- Database survivors: partial writes, clears, positions persistence, protected fields, empty body,
  and missing-profile behavior.

### DB-MOVE-03 — reminder copy matrix

- Current: `state-aware reminder copy` at the start of `push/notify.database.test.ts`.
- Evidence: state-specific titles and locked-only check-in language for both reminder kinds.
- Destination: a fast `push/notify.test.ts`.
- Database survivors: end-to-end recipient/device selection, message content composition for a real
  match, attendance-close silence, token outcomes and event records.
- Do not remove the `attendance_close` null assertion inside the database composition test merely
  because the pure function is tested elsewhere; there it proves the sender and decision agree.

### DB-MOVE-04 — rating policy and conversion

- Current: `names the 24-hour policy and the integer persistence boundary` in
  `rating/service.database.test.ts`.
- Evidence: scheduled reveal instant, star-to-integer persistence conversion, and not-due decision.
- Destination: a fast `rating/service.test.ts`; split the three unrelated assertions for diagnostic
  quality if implemented.
- Database survivors: stored reveal timestamp, unique upsert integer, checked-in gate, reveal and
  history/profile updates.

### DB-MOVE-05 — unique-violation classification

- Current: `recognises the database race loser...` in `squad/membership.database.test.ts`.
- Evidence: PostgreSQL `23505` classification versus deadlock and ordinary errors.
- Destination: a fast `squad/membership.test.ts`.
- Database survivors: actual normalized-handle collision, absence of partial rows and every
  membership query/write case.

### DB-MOVE-06 — membership pre-SQL validation

- Current: four production-service decisions in `squad/membership.database.test.ts`:
  - a name with no letters or numbers is rejected before `createSquad` opens its transaction;
  - an empty search query returns before constructing SQL;
  - an over-length search query is rejected before constructing SQL; and
  - invalid `popularSquads` limits are rejected before constructing SQL.
- Destination: the fast `squad/membership.test.ts` proposed by DB-MOVE-05, using a fail-on-access
  database stand-in. If a guard disappears, the test must fail when production first touches the
  stand-in rather than silently accepting a mocked query path.
- Split the valid `MAX_POPULAR_SQUADS` assertion from the invalid-limit matrix and keep it in the
  database suite because the valid boundary proceeds through the real query.
- Database survivors: objectionable-name rejection with proof that neither a squad nor membership
  row is written; wildcard escaping; archived/private filtering; counts and safe result shapes;
  the valid maximum limit; normalized-handle collision; and partial-write protection.

### Expected effect

These moves let focused pure-rule runs avoid PGlite and make lane ownership honest. They do **not**
reduce the database file count (25), and their full-suite wall-time effect is expected to be small.
Measure it rather than advertising it. Their main value is fast feedback and a cleaner basis for
later database-worker and reset measurements.

## Apparent duplication that should not be removed

1. **Account deletion and squad leave** both transfer or cancel hosted matches, but they enter
   through different transactions and disagree deliberately about roster/history removal.
2. **Match visibility, player squad filtering and guest identity projection** repeat privacy states
   because each SQL projection can leak independently. A helper test cannot substitute for all
   three queries.
3. **Legacy squad service and bootstrap tests** are helper-versus-caller composition. The lookup can
   be correct while signup calls it incorrectly, or vice versa.
4. **Search and popular squad safe-shape assertions** protect two separately constructed discovery
   queries. Sharing a mapper later may change the calculation, but today removing either assertion
   would leave one projection unguarded.
5. **Sequential idempotence cases** often resemble unique-index tests but also assert the service's
   returned disposition and persisted audit events. Constraint coverage alone does not replace
   those outcomes.

## Concurrency honesty

Two files issue simultaneous promises against PGlite:

- lineup: two host devices saving the same revision;
- QStash: two cleanup calls recording each cancellation once.

PGlite serializes transactions. These tests prove the result after PGlite's serialization and keep
useful stale-write/idempotence guards, but they cannot prove behavior under two real PostgreSQL
transactions. Do not delete them. Batch 5 should either add a deliberately injected interleaving
at the application seam or put the narrow claim in an explicit non-production real-Postgres lane.

The push-token refresh test is different: its fake sender deliberately performs the refresh between
the token snapshot and compare-and-delete. That is an injected interleaving and remains meaningful
without claiming PGlite scheduled two database transactions concurrently.

## What timing must answer before Batch 1/2

1. Per-file test span for all 25 database members.
2. Cold migration/startup cost versus reset cost.
3. How many resets actually execute after parameter expansion.
4. Median and range for database worker counts 1, 2 and 3, on otherwise comparable samples.
5. Whether the known cold-start hook timeouts correlate with worker count or simultaneous agent
   load.

Until those numbers exist, no behavioral database test is approved for consolidation or deletion,
and no harness optimization is approved beyond prototyping on a separate reviewed branch.
