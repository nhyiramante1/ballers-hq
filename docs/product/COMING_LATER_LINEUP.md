# Coming-later lineup eligibility — #312

Base: `c795d6ec`. Branch: `codex-og/coming-later-lineup`.

A verified player who is in and has an arranged arrival can now appear on the editor bench and be placed by a controller. The shared `lineupEligible` rule is `countsAsConfirmed || comingLater`; it is used by the editor, initialization of saved placements, match bench, server lineup writers and mock. Confirmed counts, lock thresholds and turnout retain the existing `countsAsConfirmed` rule.

The bench chip shows the arrival time in the squad timezone. Existing tap and drag controls place the player; leaving them benched is valid. Reopening the editor retains a manually saved placement. Detail staleness and viewer bench state also recognize the expanded eligibility, including a coming-later player who has already been placed.

Generation candidates still require `countsAsConfirmed`. Automatic refresh preserves controller-owned placements and benches arranged arrivals instead of auto-placing them. Lineup history now records coming-later bench IDs, so check-in changes confirmation/attendance without moving a player off a saved bench. Placed-only pre-kickoff balance, side ownership, permissions and revision checks remain enforced.

## Validation

- Focused suite: 9 files, 210 tests. Includes real PostgreSQL-compatible disposable PGlite databases for legacy/side saves, arranged arrivals, check-in and mock/server eligibility parity.
- Fast suite: configured packages-fast/mobile-fast/web-fast projects, 431 files and 3,883 tests.
- Shared, mobile and web TypeScript checks passed. Next route types generated locally before web typecheck.
- Actual local Expo LineupScreen: 390px and 1440px, dark and light. Coming-later bench and squad-timezone label visible; tapping into a slot, saving and reopening preserves placement. No page errors or horizontal document overflow. Real pointer drag also passed at 390px dark, including save/reopen.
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

## Existing assertion intentionally changed

The real-database case previously called “places a scheduled-late player at check-in without disturbing manual starters” now asserts that the saved coming-later bench player stays benched on check-in. This follows #312's explicit no-lineup-jump requirement; arrival is still recorded and the player becomes confirmed. Other existing tests remain intact. Added coverage verifies both benched and placed saves, unchanged confirmed counts, pre-kickoff balance rejection, generation/automatic refresh, repeated refresh stability, home/away side ownership, mock/server acceptance/refusal parity, editor visibility, saved initialization and mock check-in stability.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the pushed feature branch and run the full merge gate if accepted. Blocker or approval: separate owner confirmation for main merge and live activation.
