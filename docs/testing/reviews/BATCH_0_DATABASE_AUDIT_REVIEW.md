# Cross-review — Codex New Batch 0 database audit

Reviewer: Codex OG, Sol High

Reviewed branch: `origin/codex-new/test-efficiency-b0-baseline`

Initial reviewed commit: `ee37b06d034267942b64b778e88e139b0642dc2f`

Database-audit commit: `07f56f59613837d5d28ed87a5d1a9e1188c81f23`

Corrected audit commit: `8aa31894cc74452d34be842b5414ecae4bd4a585`

Verdict: **accepted as a Batch 0 classification artifact; no implementation authorized**

## Re-review resolution

The corrected audit resolves both blocking findings without broadening implementation authority:

- its shared cost explanation now distinguishes the three candidates that inherit a database hook
  from the two top-level sibling suites that do not; and
- DB-MOVE-06 now records the four missed pre-SQL membership decisions, uses a fail-on-access
  database stand-in as the intended fast seam, splits the valid maximum-limit assertion, and names
  the database survivors explicitly.

The original findings remain below as the review record. This acceptance approves the database
audit map only. It does not approve test movement, fixture cleanup, runner changes, harness changes,
or deletion.

This review inspected the proposed lane moves and keep decisions against the source tests and
production helpers. No test, runner, harness, or product code changed, and no full suite ran.

## Finding 1 — two proposed moves do not currently inherit a database reset

Priority: blocking accuracy of the cost map.

The audit says every proposed test currently runs in a file whose `beforeEach` starts or resets
PGlite. That is true at the file level, but the implied per-test cost is false for DB-MOVE-02 and
DB-MOVE-03:

- `profilePatch` is a top-level `describe` after `profile updates against a real database` closes,
  so it does not inherit that block's `beforeEach`.
- `state-aware reminder copy` is a top-level `describe` before `reminder push against a real
  database`, so it does not inherit the later block's `beforeEach` either.

DB-MOVE-01, DB-MOVE-04 and DB-MOVE-05 do inherit their enclosing database hook. All five moves are
still sound: DB-MOVE-02 and DB-MOVE-03 make focused lane selection and evidence ownership honest,
and keep pure tests out of a database-named file. Amend the shared explanation so it does not claim
those two tests currently pay a PGlite reset or startup. The audit already correctly avoids claiming
a meaningful full-suite wall-time reduction.

## Finding 2 — the membership file has additional pre-SQL fast-lane candidates

Priority: blocking completeness of the database candidate map.

The `squad/membership.database.test.ts` row says to move only unique-error classification. Four
other production-service decisions execute before any database access and should be recorded as one
additional fast-lane candidate:

1. `refuses a name with nothing to build a handle from` — `createSquad` rejects after name/handle
   validation and before opening its transaction.
2. `returns nothing for an empty query rather than every squad` — `searchSquads` returns on the
   trimmed-empty partition before constructing SQL.
3. `bounds the search query before it reaches SQL` — the over-length partition throws before the
   query builder is touched.
4. The invalid cases in `rejects a non-positive or non-integer limit before it reaches SQL` —
   `popularSquads` rejects non-integers, non-positive values, non-finite values and values above the
   ceiling before constructing SQL.

Move these production-service decisions to the proposed fast `squad/membership.test.ts` with a
fail-on-access database stand-in. That preserves the important mutation: if a guard disappears,
the test fails as soon as production tries to touch the database. Keep the following database
evidence where it is:

- the objectionable-name case that explicitly proves neither a squad nor membership row appears;
- wildcard escaping, archived/private filtering, counts and safe result shapes;
- the valid `MAX_POPULAR_SQUADS` assertion, split from the invalid-limit matrix, because it proceeds
  through the real query;
- actual normalized-handle collision and partial-write protection.

This correction does not change the database file count or promise a release-run speedup. It makes
the Batch 0 map complete enough for Batch 1 to classify focused runs honestly.

## Items confirmed

- The proposed database lane has 24 `*.database.test.*` files plus
  `packages/db/src/testing.test.ts`; all 25 call `createTestDatabase()`.
- The 27 recorded `harness.reset()` source sites are present, including the deliberate mid-test
  resets in the lineup and harness suites. They are static sites, not an execution count.
- DB-MOVE-01 keeps injected deadlock recognition/retry separate from real transaction evidence and
  does not overclaim a PostgreSQL deadlock test.
- DB-MOVE-02 preserves omitted-versus-null and array-ownership decisions while database write
  semantics remain in the database suite.
- DB-MOVE-03 preserves the real sender/composition `attendance_close` assertion after moving the
  standalone copy matrix.
- DB-MOVE-04 should split its three unrelated assertions when moved; stored reveal, unique upsert,
  checked-in gates and settlement remain database evidence.
- DB-MOVE-05 separates error-code classification while retaining the real unique-index collision
  and no-partial-write cases.
- Privacy projections for match, player discovery and guest identity are independent SQL leak
  boundaries and should not be consolidated merely because their state matrices resemble one
  another.
- Account deletion versus squad leave, legacy lookup versus bootstrap composition, and search
  versus popular safe-shape assertions retain distinct persistence or query evidence.
- The lineup and QStash `Promise` tests prove outcomes after PGlite serialization, not real
  concurrent PostgreSQL transactions. The push-token refresh case is a deliberately injected
  interleaving and is correctly distinguished.

## Resolution

No further author correction is required. The database audit may enter `test-efficiency/program`
as a classification artifact alongside the separately accepted non-database audit. Test moves,
runner changes, fixture cleanup and deletions remain unauthorized until their later reviewed batch.
