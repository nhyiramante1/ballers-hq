Status: submitted

# Two modes, one account — server evidence

The active-board protocol says implementation runs at Sol medium even though this assignment's
heading asks for a later High review. This submission therefore does not claim to replace Codex
OG's required High review. It implements §7 of `ORGANISER_ROLE_DESIGN.md` on
`codex-third/app-mode`, based on `feature/matchday` at `ad646e4`.

## Contract delivered

- `profiles.app_mode` is the server-owned account setting. It lives on `profiles`, not Better
  Auth's provider-account table: one user may have multiple identity-provider rows, while a mode
  belongs to the one signed-in person.
- `MyProfile` exposes `appMode` and `canOrganize`; `PATCH /api/me` changes mode only for a marked
  client, and organising mode is refused until the account owns an organiser fixture.
- Marked match-list reads return the current mode's projection. Organising returns fixtures the
  account organises. Playing preserves ordinary matches, another organiser's fixture offered to
  either squad, and an organiser's own match when they are also on its roster.
- Unmarked requests always receive the playing projection. A push registration also records
  header presence per device, so a build 19 device remains effectively playing even when a newer
  device switches the same account.
- Playing and organising notifications are routed as separate categories. APNs payloads carry the
  owning mode so the client can switch before opening the deep link. Confirmed-player match traffic
  deliberately crosses the boundary; fixture-only traffic does not.
- A mode-suppressed notification is inserted into `pending_mode_notifications`, not discarded. The
  oldest 50 are retried when the account enters that mode or a device registers there, and a row is
  removed only after APNs accepts a delivery.
- The shared mock stores and enforces the same account mode, eligibility, private projection, and
  match-list filtering rules.

## Migration handoff

No migration number was chosen and no migration or snapshot was hand-edited. The merge seat must
generate one additive migration for all of the following before integration:

- `profiles.app_mode text not null default 'playing'`
- `push_tokens.client_build text null`
- `pending_mode_notifications`, including its user/mode/created index, mode check, user cascade,
  and nullable match reference

`packages/db/src/testing.ts` and `concurrency-testing.ts` contain clearly labelled review-only DDL
bridges so the author gate exercises the named schema before that generated migration exists. The
merge seat should remove those bridges when the generated migration lands.

## Evidence

- Focused shared regression: 54 files / 699 tests passed.
- Focused web regression: 98 files / 883 tests passed.
- Account-mode profile database suite: 20/20 passed.
- Mode-filtered match-list database suite: 4/4 passed, including both home and away chairs.
- Transactional match-notification database suite: 25/25 passed, including durable suppression,
  replay, build 19 device compatibility, cross-mode own-match delivery, and split organiser/player
  copies.
- The first release attempt collected all 275 files and exposed two test-integration gaps: the
  separate two-connection harness lacked the review-only `app_mode` bridge (five failures), and one
  exact rating-payload assertion lacked `mode: playing` (one failure). Both failed files then passed
  together, 9/9.
- Final `pnpm --config.verify-deps-before-run=false typecheck`: all four workspaces passed. The flag
  only prevents pnpm from trying to replace this worktree's links to the repository's already
  installed dependencies.
- Final `pnpm --config.verify-deps-before-run=false test:release`: collection parity 275 files;
  275/275 files and 2,980/2,980 tests passed in 135.89 seconds.

## Review focus

Codex OG should concentrate on the category split in `match-events.ts`, the per-device legacy rule,
the queue's delete-only-after-delivery guarantee, and whether the three named schema additions are
captured together by the merge-seat migration.
