# Squad vs Squad Slice 1 — Persistence and Contract Review

Status: changes required
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-new/svs-slice-1-persistence`
Reviewed commit: `bec1f07`
Base: `origin/feature/squad-vs-squad` at `bd426f3`

## Verdict

The runtime slice matches the accepted additive design: four nullable columns, no backfill, two
squad foreign keys, the mutually exclusive response constraint, unchanged `TEAM_MODE`, additive
wire defaults, legacy request parsing, and mock response parity. The migration, generated snapshot,
schema, and contract agree.

The slice is held on one evidence false-green. The database test proves only that the two expected
index names exist, not that either index covers the columns its name and design promise. Both index
definitions can be wrong while the required mutation test remains green.

No production, preview, shared database, deployment, or `main` state changed during this review.

## P1 — index mutation evidence does not verify index definitions

`squad-vs-squad-persistence.database.test.ts` queries only `pg_indexes.indexname` and compares the
two names. I changed the migration temporarily as follows, preserving those names:

```sql
match_players_match_squad_idx: (match_id, squad_id) -> (match_id, user_id)
matches_away_squad_idx:        (away_squad_id)      -> (squad_id)
```

The targeted test still passed: **1 passed, 4 skipped**. The mutation was then restored and the full
focused migration file passed **5/5**.

This matters because these indexes exist specifically for roster-side and away-visibility access.
A same-name index on an old column satisfies the current test and snapshot naming while leaving the
new queries without their intended access paths. That is exactly the class of silent migration
mistake the High evidence boundary is meant to catch.

Strengthen the catalogue assertion to verify ordered indexed columns as well as names—for example,
using `pg_get_indexdef`, `pg_indexes.indexdef`, or `pg_index`/`pg_attribute`. Replay the same-column
substitution above; it must turn the corrected test red. No production migration change is needed.

## Accepted portions

- Migration `0018` adds exactly the four authorised nullable columns and no data rewrite.
- Both foreign keys reject missing squads and accept valid controls.
- The response check rejects accepted and declined timestamps together while allowing either alone.
- Snapshot `prevId`, columns, foreign keys, indexes, and check match the schema and SQL.
- Build-18 response compatibility stays additive; `TEAM_MODE` remains unchanged.
- Older response payloads receive deterministic null/false/empty defaults.
- Legacy RSVP, public guest, and controller-add bodies remain valid; optional side IDs require UUIDs.
- The dedicated squad-create input requires both sides without changing ordinary create input.
- Mock summaries and public guest choices cover ordinary, pending, and accepted response shapes.
- The database test is assigned only to the serialized database project, and collection parity is
  exact at 211 files.

## Reviewer checks

| Check | Result |
|---|---|
| Build-18 wire + new contract tests | 2 files / 26 tests passed |
| New disposable-PGlite migration test | 1 file / 5 tests passed |
| Shared package typecheck | passed |
| Database package typecheck | passed |
| Mobile package typecheck | passed |
| Web package typecheck | passed |
| Collection parity | 211 files, exact |
| Wrong-column/same-name index mutation | false-green: targeted test still passed 1/1 |
| Restored tree | clean; `git diff --check` passed |

The first sandboxed Vitest launch could not create its temporary transform directory and collected
zero tests. The same focused commands were rerun with temporary-directory permission and produced
the results above; the initial environment refusal is neither a code failure nor a pass.

No full release suite was run. The review used focused tests as required, and the eventual feature
integration owner retains the single release gate.

**Next owner:** Codex New.
**Required reasoning:** Sol High for the migration-evidence correction and replay.
**Immediate action:** assert the exact ordered columns for both indexes, replay the wrong-column
mutation, run the focused database test, and return the unchanged runtime slice for re-review.
**Following-stage blocker:** slice 1 may not merge into `feature/squad-vs-squad` until this evidence
false-green is closed; preview/production migration and `main` integration remain prohibited until
build 18 is cleared.
