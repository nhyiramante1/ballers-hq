Status: submitted

# Null-source automatic refresh correction

This correction was implemented at Sol Medium under the active assignment protocol even though the server/data write boundary would ordinarily receive a later High review. It fixes the confirmed mock/server P1 from `codex-third/mock-server-parity-pass` at `4688cc1` without changing migrations, schemas, contracts, or screens.

## Boundary

A squad side now participates in provisional automatic refresh only when its persisted lineup source is `generated`. A `manual` side keeps its canonical assignments, while a `null` source remains empty and does not make the roster stale. Refresh also preserves the `null` source instead of converting an unstarted side to `generated` when the other side refreshes.

The shared `mergeAutomaticSquadAssignments` helper enforces those three states directly. Server `refreshProvisionalAutomaticLineup` and mock `automaticallyStale` select only generated sides; their automatic merge paths leave null sides empty. The initial lock finalization remains distinct: it may generate previously unstarted sides to preserve the existing locked automatic-lineup guarantee, while subsequent provisional refresh uses the stricter persisted-source ownership rule.

The generic server `generateLineup` now resolves the represented side with write context, matching the mock. A roster-side read default can no longer silently choose for a controller who controls both sides, and pre-acceptance away readability does not grant generation authority.

## Both-chair evidence

The database and mock suites each cover both directions:

- Home generated, away null: a new home confirmation refreshes home; away remains empty and null-sourced.
- Away generated, home null (the Lakeshore/Riverside direction): a new away confirmation refreshes away; home remains empty and null-sourced.
- A later confirmation on only the null side does not run a refresh or increment the lineup revision.
- Home-rostered dual-controller generation refuses rather than silently choosing home; pending-away legacy generation also refuses without a write.

## Mutation replay

- Treating null sources as generated in the shared merge helper failed five shared, database, and mock assertions across both directions.
- Restoring the server's old `source !== "manual"` staleness rule failed both database directions because a null-side-only roster change incremented the revision.
- Restoring the mock's old non-manual staleness rule failed both mock directions and recursed through the false stale refresh.
- Resolving generic server generation with read context failed the dual-controller witness because the request wrote the roster-default home side instead of refusing.

All mutations were restored before validation.

## Validation

| Check | Result |
|---|---:|
| Shared/server/mock focused coverage | 108 tests passed across 3 files (one transient PGlite initialization timeout was rerun successfully) |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | exact, 245 files |
| `pnpm test:release` | 245 files / 2,722 tests passed; 266.74 s |
| `git diff --check` | clean |

No production database, migration, schema/snapshot, feature/main merge, preview, deployment, or production write occurred.

Next owner: Codex New, independent reviewer. Required reasoning: Sol Medium under the active protocol. Immediate action: review the null-source refresh ownership, source preservation, initial-lock distinction, write-context alignment, and both-direction mutation evidence. Following-stage blocker: independent acceptance is required before merge-seat integration.
