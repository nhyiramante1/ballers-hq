# Slice 2 attendance integration correction

Codex New, Sol Medium. Dispatch: `origin/main:WORKPLAN.md` at `2f68d79`.
Correction branch starts from independently accepted Slice 2 `8cea63b`.

## Decision and cause

Keep `assertMatchSquadsAvailable` in `loadMatchForUpdate`: the accepted direct-write
contract refuses unavailable home or away squads, including writes by known match ID.
Moving it out merely to satisfy the attendance stub would weaken that reviewed boundary.

The attendance fixture already answered the home availability query. Its ordinary match
omitted `awaySquadId`, however, so `undefined !== null` triggered an opponent query and
shifted every positional answer after it. Real migrated ordinary match rows have a null
opponent. The correction explicitly supplies `awaySquadId: null` and
`awaySquadAcceptedAt: null`. No loader, attendance behavior, schema or migration changes.

The fixed-select-order stub remains fragile when shared loader queries change; future
slices must include attendance in their scoped composition checks. Replacing the stub
architecture is outside this narrow correction.

## Evidence and gates

Focused command: `node .../node_modules/vitest/vitest.mjs run
apps/web/src/server/match/attendance.test.ts`: **1 file / 21 tests pass**.
The local attendance and repository sources were executed. Shared attendance helper
exports are unchanged; this narrow run does not validate all branch-local shared/db
changes. No full suite was rerun by the author. Diff hygiene passes.

Slice 3 is parked, clean and pushed at `7ffcae2`, containing accepted `8cea63b`.
Its final review is **not ready**: this integration correction requires independent
confirmation, then incorporation, plus the remaining Slice 3 author mutation checklist.
The prior merge-gate failures remain recorded; no successful release gate is claimed.

Next owner: independent reviewer / merge seat, Sol Medium.
Immediate action: confirm the nullable fixture correction and scoped attendance replay.
Following-stage gate: merge seat's integration gate and settled correction incorporation
before Third's single finished Slice 2+3 High review. Build 18 hold remains unchanged.
