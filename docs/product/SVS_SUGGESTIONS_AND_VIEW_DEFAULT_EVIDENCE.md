Status: submitted

# Opponent suggestions and account lineup-view default — author evidence

Branch: `codex-og/svs-suggestions-and-view-default`  
Base: `origin/feature/squad-vs-squad` at `f48d124`

## Implemented boundary

- Create → Another squad now loads the existing server-ranked opponent suggestions while the
  search is empty. Two typed characters replace suggestions with the dedicated authenticated
  opponent search. Both demo and HTTP modes follow this one `MatchApi` dispatch.
- Suggestions and typed results pass through the same row component. Each row carries the squad's
  crest, name, and correctly pluralized live member count.
- Changing the selected home squad invalidates an in-flight opponent lookup, clears the old rows,
  and reloads suggestions for the new home squad. Request generations prevent a late response from
  replacing rows belonging to a newer query or squad.
- Account now exposes the served `lineupViewMode` beside Cross-squad ratings. “Both squads” and
  “Only ours” are an accessible radio choice, and the write sends the current
  `lineupViewRevision`; the reloaded private profile supplies the next mode and revision.
- The account control is shown only when `supportsSquadMatchSettings` is server-stated. No server,
  contract, schema, migration, feature-line, Build-18, or production behavior changed.

## Evidence

- Focused restored matrix: **8 files / 96 tests passed**, covering empty/typed lookup dispatch,
  the shared crest/member row, Account composition and revision payload, HTTP transport, mock
  suggestions/settings, contract routes, and the real match-screen lineup toggle.
- Both-chair check: the real composed match-screen lineup-view test passed its home and away cases,
  including both → ours → both with the viewer's own squad id and current preference revision.
- `pnpm typecheck`: **passed** for shared, database, web, and mobile.
- `pnpm test:release`: collection parity **240 files**; **240 files / 2,632 tests passed** in
  **129.19 s**. This was the branch's single full release-gate run.
- `git diff --check`: passed.

## Mutation replay

Each mutation ran alone and was restored before the final focused matrix and release gate:

| Mutation | Red witness |
| --- | --- |
| Treat an empty opponent query as no results | The empty-query dispatch test received `[]` instead of the ranked suggestion row and observed no suggestion call. |
| Replace the stored lineup preference revision with `0` | The Account composition test observed `expectedPreferenceRevision: 0` instead of the loaded revision `7`. |
| Drop the squad's crest from the shared opponent row | The row composition test observed `crest: null` instead of the supplied crest. |

Next owner: Claude OG. Required reasoning: Sol Medium under the active assignment protocol.
Immediate action: inspect both controls on device, then take the clean branch through the screen
merge lane. Following-stage blocker: owner on-device acceptance and Claude OG's feature-line merge
gate; this branch does not authorize a feature/main merge or deployment.
