Status: submitted

# Finished-lineup label and scratch-file polish

## Scope

- Branch: `codex-third/polish-batch`
- Base: `origin/feature/matchday` at `e7a2596a`
- Owner: Codex Third
- Reviewer: Codex New

## Behavior

- A lineup is provisional only while its match is not finished and has no lock timestamp.
- Completed, settled, and cancelled legacy matches with `lockedAt: null` no longer show
  `Provisional` on match detail or the lineup editor.
- Home's upcoming selection continues to exclude all terminal statuses, and its completed-match
  card is explicitly covered against provisional copy.
- Upcoming unlocked matches retain the provisional warning; locked upcoming matches do not.
- Removed the root scratch files `led.cjs` and `m.cjs`.

## Verification

- Focused tests:
  `pnpm test -- apps/mobile/src/view-models/match.test.ts apps/mobile/src/screen-tests/lineup-editor-consumers.test.tsx apps/mobile/src/screen-tests/match-result-actions.test.tsx apps/mobile/src/screen-tests/reachability.test.tsx`
  — 4 files, 134 tests passed.
- Typecheck: `pnpm --filter @campus-ball/mobile typecheck` — passed.
- Diff hygiene: `git diff --check` — passed.

## Mutation evidence

Restoring the old `lockedAt === null`-only rule failed three intended assertions:

1. the pure status matrix rejected completed/settled/cancelled as provisional;
2. the rendered lineup editor exposed its provisional caption on a finished match;
3. the rendered match-detail section exposed its provisional trailing label on a finished match.

The correct rule was restored and the focused suite passed again.
