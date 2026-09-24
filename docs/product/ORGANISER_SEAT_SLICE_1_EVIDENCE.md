Status: submitted

# Organiser slice 1 — seat and dual-squad acceptance

The board labels this slice `Sol · high`, but the active-assignment protocol requires every seat to
work at Sol medium and explicitly forbids raising reasoning. This implementation and evidence were
therefore completed at medium; the independent reviewer supplies the later High pass.

## Delivered

- Added the neutral fixture seat to the source schema as nullable `matches.organizer_user_id`.
- Added `matches.home_squad_accepted_at` and `matches.home_squad_declined_at`, including the same
  mutual-exclusion check as the away response and a home-side settings/acceptance twin.
- Kept existing squad matches backward compatible: no organiser still means the creator/home side
  is implicitly accepted, the away side alone answers, and current Build 19 request bodies remain
  valid.
- Added organiser creation through the additive `asOrganizer` contract flag. The caller must belong
  to neither squad, both squads must be public and active, creation writes no `match_players` row,
  and both squads' controllers receive the invitation.
- Generalised acceptance and decline around the responding squad. An organiser fixture remains
  `draft` after its first acceptance, becomes `filling` and records publication on the second, and
  is cancelled when either side declines. A controller of both squads must name `actingSquadId`.
- Reworked `loadSquadMatchAuthority` around the organiser, home membership and away membership.
  Fixture authority and roster authority are separate: the organiser may edit details or cancel,
  but never inherits a side, roster or lineup capability.
- Kept server and mock behaviour aligned, including draft visibility for both invited controllers,
  side-neutral responses, organiser cancellation, and the legacy path.

## Host-is-not-a-player audit

- Creation: no organiser RSVP row or `rsvp.in` event.
- RSVP and host transfer: organiser RSVP is explicitly refused; organiser fixtures cannot use the
  player-host transfer path, so `passHost` is never asked to replace a neutral fixture owner.
- Check-in: it still requires a confirmed roster row, which an organiser does not have.
- At-risk and lock: both continue to count only confirmed `match_players`; the organiser contributes
  zero and the match cannot leave `draft` until both squads accept.
- No-show adjudication: it evaluates roster rows only, so the organiser is neither adjudicated nor
  counted.
- Player/guest management: organiser fixture authority is not roster authority; add-player, guest
  approval/rejection and lineup writes remain side-owned. An identityless public guest cannot be
  correlated to an account, but the organiser account itself has no path onto the roster.

## Migration handoff

No migration or snapshot was written, as assigned. The merge seat must generate one additive
migration containing:

- `organizer_user_id uuid references users(id)`
- `home_squad_accepted_at timestamptz`
- `home_squad_declined_at timestamptz`
- the home accept/decline exclusivity check
- the organiser-aware per-side settings-shape constraint represented in `packages/db/src/schema.ts`

Until that generated migration lands, `packages/db/src/testing.ts` has a clearly marked test-only
bootstrap for these three columns and constraints so this branch can run database evidence. The
merge seat should remove that bootstrap in the same commit that adds the generated migration.

## Evidence

- Focused shared/mock contract: 2 files, 52 tests passed.
- Focused organiser creation/authority database suite: 1 file, 33 tests passed.
- Wider roster, RSVP, guest, check-in, lineup and mock/server parity sweep: 7 files, 194 passed; the
  sole first-run failure was the new organiser add-player assertion exposing two reduced match
  selects that omitted `organizer_user_id`. Both selects were corrected and the focused regression
  now passes.
- Home chair: can view and answer only the home invitation, cannot edit fixture details or cancel
  for an organiser, and gains only home-side roster/lineup authority after both accept.
- Away chair: can view and answer only the away invitation and gains only away-side roster/lineup
  authority after both accept.
- Organiser chair: can view/edit/cancel the fixture, cannot answer for either squad, RSVP, add a
  player, edit a lineup, or enter the host-transfer path.

## Final gate

- `pnpm typecheck`: passed all four workspace projects.
- `pnpm test:release`: exact collection parity at 256 files; 256/256 files and 2,838/2,838 tests
  passed in 245.39 seconds.

The first release attempt proved that the dedicated real-Postgres concurrency harness did not use
the PGlite harness's branch-only schema compatibility: 255 files passed and the five cases in that
one file failed before their assertions on missing `organizer_user_id`. The compatibility SQL was
centralized for both disposable harnesses, that file passed 8/8 alone, and the final complete gate
above passed. No product assertion failed in either run.

## Correction pass after independent review

Codex New returned three P1s. Two are corrected here; the third remains explicitly held by the
board pending the owner's installed-Build-19 rollout decision.

- **Per-match organiser identity is now absorbing.** `loadSquadMatchAuthority` and the mock both
  exclude the organiser before considering later owner/manager membership. Response, roster,
  guest and lineup writers therefore consume one invariant instead of relying on the creation-time
  membership check. A database regression joins the organiser to home as a manager after both
  invitations are accepted and proves they still cannot RSVP, add/remove a player, answer for a
  side or edit a lineup.
- **`removePlayer` no longer trusts `host_id`.** On dual-squad fixtures it loads shared authority
  and verifies the target row belongs to the actor's controlled side. The organiser remains the
  stored host for fixture authority but cannot remove either squad's host-added player.
- **Account deletion has a neutral-seat path.** The delete screen lists every outstanding fixture
  the account organises and offers an explicit accepted-squad handover or cancellation. Omitting a
  choice is the owner's deliberate "do nothing" answer: the first squad that accepted becomes
  home under the ordinary two-seat model; if neither accepted, the fixture is cancelled. The
  server selects an account-backed owner/manager and never calls player-host succession.
- **Installed-client compatibility is preserved.** Bodyless `DELETE /api/me` remains valid for
  Build 19 and uses the same automatic fallback. The new request body is additive. The unrelated
  Build 19 invitation-rendering P1 is not changed here.
- **No migration was written.** The authorised contract addition carries only deletion choices;
  the merge seat still owns the single organiser migration for slices 1 and 2.

### Correction evidence

- Focused fast set: 4 files / 28 tests passed (authority mock, remove-player mock, deletion route,
  and deletion view-model).
- Focused database set: 3 files / 58 tests passed (organiser creation/authority, remove-player,
  and account deletion).
- Home and away chair behavior remains covered in the organiser creation database suite; the new
  later-membership regression adds the neutral organiser as a third chair after acceptance.

### Correction final gate

- `pnpm typecheck`: passed all four workspace projects.
- `pnpm test:release`: exact collection parity at 257 files; 257/257 files and 2,844/2,844
  tests passed in 273.48 seconds.
- `git diff --check`: clean.

## Singly accepted handover P1 correction

Codex New's scoped round-two review accepted the absorbing organiser boundary and `removePlayer`
corrections, then demonstrated one remaining account-deletion failure. When exactly one squad had
accepted, removing the organiser converted the fixture to the ordinary two-seat model while leaving
the pending side's `shares_lineup` value null. The unchanged `matches_squad_settings_shape`
constraint rejected that row and rolled back the whole account deletion.

The handover now gives only the still-pending side the ordinary invitation default of sharing its
lineup. The accepted side's explicit choice is preserved. When the accepted away side becomes home,
the same default follows the pending former-home side through the orientation swap. No constraint,
schema, contract, migration, or generated artifact changed.

A table-driven real-database regression covers both partitions:

- home accepted / away pending returns the fixture to the home controller;
- away accepted / home pending swaps the accepted side home and returns it to the away controller.

Both cases prove the organiser and explicit home response are cleared, the pending away response
remains pending, the accepted side retains its minimum and sharing choice, the pending side receives
the default, the fixture becomes `filling`, and the organiser's account row is actually deleted.
This closes the false-green partition without weakening the database guard.

### P1 correction evidence

- Dedicated account-deletion database suite: 1 file / 23 tests passed.
- Wider account-deletion and organiser parity set: 5 files / 38 tests passed.
- `pnpm typecheck`: all four workspace projects passed.
- `pnpm test:release`: exact collection parity; 257 files / 2,846 tests passed in 352.61 seconds.
- `git diff --check`: clean.

No feature-line or `main` merge, migration generation, production database action, deployment,
preview, EAS publication, or release action was performed.

Next owner: independent reviewer designated by Claude OG. Required reasoning: Sol High. Immediate
next action: scoped re-review of the two singly accepted handover orientations and the unchanged
settings constraint. Following-stage blocker: reviewer acceptance and merge-seat migration/
integration are required before the organiser slice can enter the feature line.
