Status: submitted

# Organiser handover implementation evidence

Implementation branch: `codex-new/organiser-handover`
Base: `origin/feature/matchday` at `8244dcc`
Dispatch: `origin/main` at `b4a6b0b`

This assignment was implemented at the active protocol's required Sol medium level even though the
dispatch heading requested High. It requires an independent OG review before integration.

## Delivered boundary

- A current home-squad owner or manager may name one neutral, active account as the pending
  organiser. The server rejects either squad's members and a block in either direction before it
  writes the offer.
- Only the named person can see and accept the pending offer. Acceptance preserves the original
  host, both squads, roster rows, thresholds, lineup state, consent and any reported data.
- The accepted organiser receives the existing organiser authority and may step down while no
  result exists. Stepping down clears organiser-only home acceptance and returns authority to the
  original two-seat model without creating an organiser history or transfer path.
- A result, current organiser, or existing offer closes the relevant transition. There is no
  organiser-to-organiser transfer, partial delegation, decline action or post-result handover.
- Server routes, shared contract, mobile HTTP adapter and in-memory mock implement the same three
  actions and viewer-relative capabilities. The offered user is visible only through the normal
  authenticated match response; bystanders cannot discover the match or pending identity.
- `matches.organizer_offer_user_id` is nullable. No migration number was chosen and no numbered
  migration or snapshot was edited. The merge seat must generate the migration and remove the
  explicit PGlite/embedded-Postgres compatibility statements when it assembles the feature.

## Witnesses

- Database witnesses: home owner, home manager, away owner, offered neutral person and unrelated
  bystander; member and blocked-candidate refusal; acceptance state preservation; step-down and
  post-result refusal.
- Mock witnesses: home-chair offer, away-chair refusal, offered-person visibility/acceptance,
  original-host preservation, step-down and post-result refusal.
- Focused checkpoint: 2 files, 8 tests passed.
- Scoped typecheck: all four workspace projects passed.

## Full gate

- `pnpm --config.verify-deps-before-run=false typecheck`: passed across shared, database, web and
  mobile.
- `pnpm --config.verify-deps-before-run=false test:release`: passed on its only run; collection
  parity found 277 files and Vitest passed 277 files / 3,002 tests in 140.35 seconds.
- Both-chair check: the database witness proves home owner and home manager success and away owner
  refusal; the mock witness independently proves the home/away distinction.

No production database, deployment, build, feature branch or `main` write occurred.
