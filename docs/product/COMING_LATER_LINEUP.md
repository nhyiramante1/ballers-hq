# Coming-later lineup eligibility — #312 and #315

Base: `c795d6ec`; #315 rework follows `0cfedf59`. Branch: `codex-og/coming-later-lineup`.

A verified player who is in and has an arranged arrival can now appear on the editor bench and be placed by a controller. The shared `lineupEligible` rule is `countsAsConfirmed || comingLater`; it is used by the editor, initialization of saved placements, match bench, server lineup writers and mock. Confirmed counts, lock thresholds and turnout retain the existing `countsAsConfirmed` rule.

The bench chip shows the arrival time in the squad timezone. Existing tap and drag controls place the player; leaving them benched is valid. Reopening the editor retains a manually saved placement. Detail staleness and viewer bench state also recognize the expanded eligibility, including a coming-later player who has already been placed.

Generation candidates still require `countsAsConfirmed`. Automatic refresh preserves controller-owned placements and excludes not-yet-arrived players from new automatic placements. On check-in, a coming-later player is auto-placed into a free spot, respecting the match cap and existing controller edits. The exception is a controller save that deliberately left them unplaced: that saved bench choice survives check-in and later system refreshes. A controller-placed coming-later player retains their slot.

System generation does not record not-yet-arrived players as known bench. Server events carry existing saved bench choices through automatic updates; the mock stores bench snapshots separately from roster snapshots so an earlier confirmation or placement cannot be mistaken for a later bench choice. Placed-only pre-kickoff balance, side ownership, permissions and revision checks remain enforced.

## Validation

- Focused suite: 9 files, 216 tests. Includes real PostgreSQL-compatible disposable PGlite databases for legacy/side saves, arranged arrivals, check-in and mock/server eligibility parity.
- Fast suite: configured packages-fast/mobile-fast/web-fast projects, 431 files and 3,884 tests.
- Shared, mobile and web TypeScript checks passed. Next route types generated locally before web typecheck.
- UI validation from accepted #312 commit `0cfedf59` (UI unchanged by #315): actual local Expo LineupScreen: 390px and 1440px, dark and light. Coming-later bench and squad-timezone label visible; tapping into a slot, saving and reopening preserves placement. No page errors or horizontal document overflow. Real pointer drag also passed at 390px dark, including save/reopen.
- Visual checks used fictional in-memory data, with all non-local browser requests blocked. Temporary fixture/provider/Metro routing overrides were removed before final checks and are excluded from the commit. No production API/database, deployment, native-device session or full release gate used.

Focused command:

```text
node node_modules/vitest/vitest.mjs run packages/shared/src/arrivals.test.ts packages/shared/src/mock/lineup.test.ts packages/shared/src/mock/fair-arrivals.test.ts apps/mobile/src/view-models/bench.test.ts apps/mobile/src/view-models/lineup-editor.test.ts apps/mobile/src/screen-tests/lineup-editor-consumers.test.tsx apps/web/src/server/lineup/service.database.test.ts apps/web/src/server/lineup/squad-settings.database.test.ts apps/web/src/server/match/fair-arrivals.database.test.ts
```

Fast command:

```text
node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast
```

Typechecks:

```text
node node_modules/typescript/bin/tsc --noEmit -p packages/shared/tsconfig.json
node node_modules/typescript/bin/tsc --noEmit -p apps/mobile/tsconfig.json
node node_modules/next/dist/bin/next typegen apps/web
node node_modules/typescript/bin/tsc --noEmit -p apps/web/tsconfig.json
```

## Check-in assertion clarification (#315)

The owner's clarified rule restores “places a scheduled-late player at check-in without disturbing manual starters.” Its fixture introduces the arrival after the controller's save, so no saved bench choice exists for that player. A separate test saves the player unplaced before check-in and proves that intentional bench survives a subsequent automatic update. Further real-database coverage verifies that automatic refresh/generation never place or record waiting arrivals as bench, a fifteenth arrival cannot displace a full manual fourteen, and controller-placed arrivals retain their positions. Mock/server parity exercises waiting, controller-benched and controller-placed arrivals through the public RSVP/check-in APIs. A mock regression covers someone already confirmed and placed before arranging a later arrival.

The expanded editor/shared eligibility, arrival labels, save validation, fixed-side ownership, counts, staleness and actual-app screenshot checks from #312 remain accepted. #315 changes only automatic placement and its regression coverage. No UI refresh or new screenshot was required for this rework.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the pushed feature branch and run the full merge gate if accepted. Blocker or approval: separate owner confirmation for main merge and live activation.
