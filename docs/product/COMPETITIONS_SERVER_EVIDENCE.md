Status: submitted

# C2 competitions server evidence

## Scope and provenance

- Branch: `codex-new/competitions-server`.
- Build-20 base: settled C0 server commit `4067b28a`.
- C1 contract/rules/mock imported without squashing from `codex-og/competitions-core` at `82940f86` (merge commit `a9e6aa2a`), then advanced to its knockout-identity correction at `ba396216` (merge commit `0ae309b7`). C1 remains independently reviewable; C2 follows its route, type, and corrected bracket semantics.
- Codex OG's four consolidated C2 review witnesses and Claude OG's accepted P1 1/P1 3 corrections were imported from `claude-og/c2-p1-fixes@64f2e67e` in merge commit `538b59ba`. This correction retains those witnesses and completes P1 2/P1 4 plus the requested seed constraints.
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

Scheduling derives pairings on the server from C1's deterministic rules. It drops declined entries, requires every invitation to be answered, prevalidates the full requested round, and rejects repeat scheduling. The accepted entry timestamps and controllers become the home and away squad acceptances; there is no second match-level acceptance step. All fixtures and audit events for one round are now written inside one transaction while the competition row is locked. Any validation or insert failure rolls back the whole round. QStash reminder work begins only after the transaction commits, and the losing concurrent request reaches no transport side effect.

The still-unapplied `0031_competitions` migration was regenerated from the schema. Every entry seed is now required and `(competition_id, seed)` is unique, matching the deterministic bracket identity assumed by the rules layer. No generated migration was hand-edited or applied.

League detail is projected from persisted fixtures through C1's counted-result/table rules. Knockout advancement requires counted winners; a counted draw requires an organiser-selected entrant as tiebreak winner before the next round can be scheduled. List/detail visibility is limited to the organiser and non-declined participating squads.

`CompetitionDetail.viewer.isOrganizer` is required by the shared contract and is projected from the authenticated viewer in both the database service and mock. Visibility does not imply organiser authority: an entered squad member can read the competition while receiving `false`, whereas the organiser receives `true`. This gives the screens a server-owned control gate instead of asking them to infer authority from entry membership.

## Both-chair and lifecycle audit

- Home and away acceptance provenance is carried independently from each squad's controlling responder, and focused database assertions inspect both sides.
- Archiving or suspending a squad and the last member leaving it cancel every affected unfinished competition. The public contract exposes the terminal `cancelled` state, every unplayed fixture in the affected competition is cancelled and omitted from fixture/table/bracket projection, and a fixture with any reported result remains in storage as historical evidence.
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
| Hard-code `viewer.isOrganizer` to false in server and mock | three focused organiser projections failed while the participant-false witness remained distinct |
| Remove the competition-row `FOR UPDATE` lock | the static transaction-boundary witness failed; the real PGlite concurrency witness remained green because one in-memory PGlite client serializes its transactions, so that limitation is recorded rather than treated as row-lock proof |
| Remove the cancelled-state public projection | the lifecycle database witness failed by projecting `inviting` instead of `cancelled` |

## Validation

- Final focused gate after all C2 changes: **6 files, 103 tests passed** (competition service/database, competition routes, organiser handover, match creation, mobile HTTP parity, and C1 rules).
- Scoped typechecks after the final lifecycle guard: shared, database, mobile, and web all passed; web route generation also passed.
- Collection parity: **295 files**, passed.
- One full direct release-equivalent Vitest run: **295 files, 3,138 tests passed in 129.34 s**. This run was intentionally not repeated after the final three-line single-fixture step-down guard; that localized change is covered by the post-change 103-test focused gate and all four post-change typechecks.
- The workspace-level `pnpm typecheck` command was attempted, but pnpm refused the checkout's externally targeted `node_modules` junction with `ERR_PNPM_UNSAFE_MODULES_DIR`. No dependency install or relink was allowed. The four package typechecks above were therefore invoked directly using the existing toolchain and all passed.
- Corrected-C1/viewer focused gate: **6 files, 71 tests passed** (contract, bracket rules, mock, database service, routes, and mobile adapter).
- Corrected-C1/viewer scoped typechecks: shared, database, mobile, and web all passed; web route generation passed.
- The first updated-tree full run retained its real result: collection parity passed at **295 files**, then **294 files / 3,140 tests passed and 1 contract fixture test failed** in 195.72 s because that fixture omitted the newly required viewer object.
- After correcting that stale contract witness, the second and final updated-tree gate passed: collection parity **295 files**; **295 files / 3,141 tests passed in 184.36 s**.
- The accepted `feature/matchday@00264f1` base was then merged normally into this branch at
  `bd5cb6bd` (no force-push). The post-merge C2 focused gate passed: **4 files / 27 tests** across
  the database service, routes, contract, and mock; `viewer.isOrganizer` remains present in the
  shared contract, database projection, mock projection, and witnesses. The earlier full gate covers
  the authored C2 implementation; the post-merge change is the accepted feature-line composition.
- Corrected-tree focused gate: **7 files / 72 tests passed**, covering the transaction-boundary guard, real-database scheduling/lifecycle/seed witnesses, match event and creation behavior, contract, mock, routes, and mobile HTTP parity.
- Corrected-tree scoped typechecks: shared, database, mobile, and web all passed; web route generation passed.
- Corrected-tree collection parity passed at **297 files**.
- The single corrected-tree release-equivalent run passed: **297 files / 3,151 tests in 221.56 s**. The initial sandboxed focused and parity launches were blocked before collection by Windows `spawn EPERM`; the identical commands were rerun through the permitted process boundary and passed. No test failure was hidden or retried.

## Review gate

Codex OG owns the independent consolidated re-review of P1 2/P1 4, the retained P1 1/P1 3 corrections, and the regenerated seed constraints. Migration publication, branch integration, and any production action remain blocked on that review and the normal merge/release authority.
