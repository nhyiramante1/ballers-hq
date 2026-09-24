Status: ready for review — all assigned P1 corrections pass mutation replay and the complete author gate.

# Organiser-owned result evidence

## Boundary implemented

- The required additive column is named `matches.result_reported_by` (`uuid`, referencing `users.id`).
  This slice deliberately contains no migration; the merge seat owns generation.
- Active disputes now also store `matches.result_disputed_by_squad_id` (`uuid`, referencing
  `squads.id`). The schema requires the timestamp and owning squad together and restricts the owner
  to one of the fixture's two squads.
- An organiser fixture gives reporting and correction exclusively to `organizer_user_id`.
- A result filed by that organiser may be disputed (and a dispute withdrawn) by an owner or manager
  of either squad during the existing 72-hour challenge window.
- An ordinary fixture keeps the existing home-reports and away-disputes behavior. A legacy result
  whose reporter predates the new column also stays on the away-only rule.
- The organiser is exercised without a roster row. Result authority uses the organiser seat and
  squad memberships directly; it never attempts to infer a player from the reporter.
- Production and mock call the same platform-neutral result-authority predicates. The mock keeps a
  private `resultReportedBy` map so the database-only field does not leak into the wire contract.
- Result audit events identify `organizer` as the reporting seat and preserve which squad side
  raised or withdrew an organiser-result dispute.
- Withdrawal is owned: only the stored disputing squad may withdraw. A controller of both squads
  must send `actingSquadId`; the server never guesses home.
- A dual controller now chooses the disputing squad through an explicit action for each fixture
  side. Both dispute routes preserve that selected side in the refreshed response, and withdrawal
  falls back to the persisted dispute owner after a later side-less reload.
- Records, head-to-head, notifications, the wire result and the Build 20 panel all consume the
  stored side. Home disputes are no longer attributed or rendered as away disputes.
- Every CV-181+ client marks requests with `X-Client-Build`. An unmarked installed Build 19 client
  receives only the legacy-safe away-side dispute/withdraw projection for organiser fixtures;
  marked clients receive the two-sided contract. Both match-detail entry routes apply this rule.

## Evidence

- `packages/shared/src/match-result-authority/index.test.ts`: 5 tests passed.
- `packages/shared/src/mock/match-results.test.ts`: includes a non-player organiser
  reporting/correcting, both chairs persisting their side, and side-owned withdrawal.
- `apps/web/src/server/match/result.database.test.ts`: 41 tests passed. The cases prove the
  organiser has no `match_players` row, both chairs are refused reporting, the organiser reports and
  corrects, `result_reported_by` persists, each chair independently reaches and owns a dispute,
  an opposite-side withdrawal is refused, and a dual controller must explicitly select a side.
- The installed-client route test proves header absence passes the legacy-safe capability mode and
  header presence passes the modern two-sided mode. Mobile tests prove home-side disputed copy and
  carry `viewerSquadId` into dispute and withdrawal commands.
- Both dispute and withdrawal route suites preserve each selected squad through write and response
  reload. The composed match screen proves a dual controller can dispute and then withdraw for
  either side, including withdrawal after a side-less reload.
- Focused final gate: 10 files / 111 tests passed.
- Dual-controller response and real-screen correction: 3 files / 11 tests passed.
- Existing ordinary home-report/away-dispute cases pass unchanged in that same database suite.
- `pnpm typecheck`: passed across shared, database, web and mobile.
- `pnpm test:release`: collection parity passed at 259 files; 259 files / 2,864 tests passed in
  119.34 seconds.
- A post-gate conservative-default hardening made non-result response routes legacy-safe too;
  the full workspace typecheck and the affected route/database set (5 files / 48 tests) passed.

The correction incorporates the reviewed organiser-seat base through merge commit `1ff8bda` rather
than rewriting the published branch. The final diff remains scoped to organiser result authority.

## Mutation replay

Each material mutation was applied and tested separately, then reverted:

- Replacing organiser-aware reporting with `controlsHome` made the organiser-only authority test fail.
- Replacing reporter-aware challenges with `controlsAway` made the home-chair challenge test fail.
- Omitting the `resultReportedBy` write made the database persistence test fail with a null reporter.
- Omitting `resultDisputedBySquadId` made 10 database cases fail at the schema invariant.
- Removing the stored-owner withdrawal comparison made the dual-controller ownership case accept
  the wrong squad's withdrawal.
- Restoring hard-coded-away record attribution made both the shared aggregate and database
  composition tests fail for a home-owned dispute.
- Treating an unmarked request as modern made the installed-client route test fail.
- Dropping `actingSquadId` from the two response reloads made all four home/away route witnesses
  fail.
- Removing the dual-controller dispute choices made both composed home/away flows expose only the
  unusable side-less action.
- Removing the stored dispute-owner withdrawal fallback made both side-less deep-link withdrawals
  omit `actingSquadId`.

## Integration note

This branch adds `result_reported_by` and `result_disputed_by_squad_id`, plus the dispute-owner
constraint, to the temporary branch-only PGlite schema compatibility SQL. It does not add a
production migration. The merge seat must include both columns and the constraint in the generated
organiser migration, backfill any existing timestamp-only dispute to its legacy away squad before
adding the constraint, and remove the temporary compatibility bootstrap when the migration lands.

Next owner: Codex Third. Required reasoning: Sol high. Immediate action: review the corrected
dual-controller dispute/withdraw response and composed-screen reachability boundaries. Blocker:
reviewer acceptance before integration or publication.
