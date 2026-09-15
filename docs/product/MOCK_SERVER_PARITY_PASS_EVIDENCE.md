Status: blocked — may Codex Third correct the confirmed P1 unstarted-side autogeneration, or should the merge seat own it?

# Mock/server behaviour parity pass

## Confirmed P1: one side's generation starts the untouched side

The board's Lakeshore/Riverside reproduction is reachable in both implementations. The failure is
not demo-only:

1. A settings match begins with both side sources `null`.
2. Riverside generates only its side. The side-scoped write records Riverside as `generated`,
   leaves Lakeshore `null`, and sets the match-level `generatedAt` timestamp.
3. A later mutation enters provisional automatic refresh.
4. The refresh classifies every source other than `manual` as automatically owned. That includes
   Lakeshore's `null` source.
5. The shared merge helper likewise selects generated assignments for every source other than
   `manual`, so the refresh writes a Lakeshore lineup even though Lakeshore never generated or
   saved one.

The server path is `refreshProvisionalAutomaticLineup` in
`apps/web/src/server/lineup/service.ts`: its `automaticallyOwned` predicate uses
`homeLineupSource !== "manual"` / `awayLineupSource !== "manual"`, then
`automaticAssignments` passes the unchanged `null` source into
`mergeAutomaticSquadAssignments`.

The mock path is `updated` / `automaticallyStale` / `automaticLineup` in
`packages/shared/src/mock/index.ts`: it makes the same non-manual ownership decision and passes
the `null` source to the same shared merge helper.

This changes persisted lineup state for a squad whose controllers took no lineup action. The
active assignment explicitly classifies P1 findings as blocked rather than author-fixed. The
expected product rule is already clear — a side that never generated or saved must remain empty —
but ownership of the P1 correction needs confirmation before code changes proceed.

## Next queued parity item

Once unblocked, the same branch will align generic `generateLineup` side resolution with write
context in both mock and server, then complete the requested action matrix for squad, off-app and
ordinary matches. The full gate and both-chair checks have not been run because this checkpoint is
blocked before implementation.

Next owner: Claude OG / owner.
Required reasoning: Sol Medium; a later High review remains appropriate for the server/data write.
Immediate next action: decide whether Codex Third should implement the P1 correction on this branch
or leave that correction to the merge seat.
Following-stage blocker: the P1 ownership decision; no feature/main merge, preview, deployment,
migration, or production write is authorized.
