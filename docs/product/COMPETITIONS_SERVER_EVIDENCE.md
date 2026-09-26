Status: submitted

# C2 competitions server evidence

## Scope and provenance

- Branch: `codex-new/competitions-server`.
- Build-20 base: settled C0 server commit `4067b28a`.
- C1 contract/rules/mock imported without squashing from `codex-og/competitions-core` at `82940f86` (merge commit `a9e6aa2a`). C1 is still independently reviewable; C2 follows its accepted route and type names.
- Migration `0031_competitions.sql` was generated only. It was not applied to any shared or production database.
- No production operation, install, deployment, release, or `main` publication was performed.

## Implemented boundary

The persistence layer contains competitions, competition entries, and match provenance (`competition_id`, `competition_round`, and the counted-draw tiebreak winner). Creation validates the C1 league/knockout limits, unique public active squads, and organiser membership before writing. Each invitation records one controlling responder; a response is single-use and ordinary members cannot respond.

The HTTP surface and mobile adapter use the C1 contract routes exactly:

- `GET|POST /api/competitions`
- `GET /api/competitions/:id`
- `POST /api/competitions/:id/entries/:squadId`
- `POST /api/competitions/:id/rounds`
- `POST /api/competition-fixtures/:matchId/tiebreak`

Scheduling derives pairings on the server from C1's deterministic rules. It drops declined entries, requires every invitation to be answered, prevalidates the full requested round, rejects repeat scheduling, and creates matches through the existing organiser-fixture service. The accepted entry timestamps and controllers become the home and away squad acceptances; there is no second match-level acceptance step. If a later fixture creation fails, already-created fixtures from that request are removed before the error escapes.

League detail is projected from persisted fixtures through C1's counted-result/table rules. Knockout advancement requires counted winners; a counted draw requires an organiser-selected entrant as tiebreak winner before the next round can be scheduled. List/detail visibility is limited to the organiser and non-declined participating squads.

## Both-chair and lifecycle audit

- Home and away acceptance provenance is carried independently from each squad's controlling responder, and focused database assertions inspect both sides.
- Archiving or suspending a squad and the last member leaving it cancel its unplayed competition fixtures. A fixture with any reported result is preserved so history and eventual counted standings are not erased.
- Declining an entry removes that squad from later visibility and pairing eligibility while preserving the response audit row.
- A competition organiser cannot step down from one fixture and detach it from the competition's authority boundary.
- Account deletion retains the existing anonymised identity tombstone used by historical foreign keys; C2 adds no destructive identity cascade.

## Mutation evidence

Each probe was applied individually, observed failing, and restored before the clean checks:

| Rule removed or changed | Detecting evidence |
|---|---|
| Permit an ordinary member to answer an entry | response-authority database case failed |
| Permit a counted knockout draw without a tiebreak | knockout advancement case failed |
| Reverse entrants before round-robin generation | exact deterministic-pairing case failed |
| Suppress lifecycle cancellation updates | archive/suspension/final-leave case failed |
| Admit a non-public squad | organiser-fixture admission case failed |
| Permit scheduling the same round twice | schedule-authority/uniqueness case failed |
| Permit a competition organiser to step down from one fixture | carried-response fixture case failed because the promise resolved instead of rejecting |

## Validation

- Final focused gate after all C2 changes: **6 files, 103 tests passed** (competition service/database, competition routes, organiser handover, match creation, mobile HTTP parity, and C1 rules).
- Scoped typechecks after the final lifecycle guard: shared, database, mobile, and web all passed; web route generation also passed.
- Collection parity: **295 files**, passed.
- One full direct release-equivalent Vitest run: **295 files, 3,138 tests passed in 129.34 s**. This run was intentionally not repeated after the final three-line single-fixture step-down guard; that localized change is covered by the post-change 103-test focused gate and all four post-change typechecks.
- The workspace-level `pnpm typecheck` command was attempted, but pnpm refused the checkout's externally targeted `node_modules` junction with `ERR_PNPM_UNSAFE_MODULES_DIR`. No dependency install or relink was allowed. The four package typechecks above were therefore invoked directly using the existing toolchain and all passed.

## Review gate

Codex OG owns the independent one-round review. Migration publication, branch integration, and any production action remain blocked on that review and the normal merge/release authority.
