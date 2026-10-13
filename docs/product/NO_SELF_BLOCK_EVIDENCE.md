# No self Block or Report — implementation evidence

Status: submitted for review

Branch: `codex-og/no-self-block`

Base: `origin/feature/matchday@7884f11f`

## Behavior

- The player profile resolves the signed-in viewer with `api.me()` and compares that id with the displayed player id.
- `PlayerSafetyActions` renders nothing for the signed-in player's own profile.
- Actions also fail closed while viewer identity is unavailable, avoiding a transient self-targeting control.
- Another player's profile still exposes the existing Report and Block/Unblock behavior.
- The shared player-profile composition applies the guard to both narrow iOS and wide web layouts.

## Scope check

Searches for `PlayerSafetyActions`, Block/Report labels, `blockUser`, and user-target report controls found no second person-targeting Block/Report surface in the mobile app. Squad and match reporting were left unchanged.

## Verification

- `vitest run apps/mobile/src/components/player/player-safety-actions.test.tsx apps/mobile/src/screen-tests/reachability.test.tsx` — 2 files, 27 tests passed.
- `pnpm --filter @campus-ball/mobile typecheck` — passed.
- `git diff --check` — passed.

