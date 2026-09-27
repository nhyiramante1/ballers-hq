Status: submitted

# C4 — squad crests on competition entries

**Author:** Codex OG · **branch:** `codex-og/competition-crests` · **base:**
`feature/matchday@15dbc3e6`.

## Boundary

The owner explicitly authorized the additive `contract.ts` change on 2026-09-27. A
`CompetitionEntry` now carries `crest`, using the existing `squadCrestSchema`. Missing wire data
defaults to `null`, so an older server or client continues to mean “render initials.” There is no
migration: the server assembles the contract value from the existing `squads.crest`,
`crest_primary`, and `crest_secondary` columns through the existing defensive `squadCrest` helper.

Every real competition read funnels through `load`, so create, get, list, invitation response, and
scheduling results all receive the current squad crest. Both seeded review competitions and newly
created mock competitions copy the corresponding mock squad’s crest; synthetic review-only squads
without a crest continue to return `null`.

This slice changes no screen. L4 can now resolve a bracket, table, or fixture squad ID against
`competition.entries` and render `SquadCrest` without widening those computed rule shapes.

## Mutation evidence

- Removing the schema default made an older entry with no `crest` fail to parse.
- Replacing the real database projection with `crest: null` failed the crested invitation witness.
- Replacing both seeded and newly created mock projections with `crest: null` failed two independent
  mock witnesses (five seeded entries and three newly created entries).

All mutations were restored before the clean runs.

## Verification

- Focused contract, mock, and real-database suites: 3 files / 28 tests passed.
- `pnpm typecheck`: all four scoped projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 308 files; 308 files / 3,232 tests passed in
  196.74 seconds.
- Home/away chair check: competition entries are neutral squad identity records, not a viewer-side
  projection. The database witness covers a crested entrant beside two initials fallbacks, and mock
  witnesses cover all participating squad IDs irrespective of later home/away fixture placement.

No migration, schema-table change, production write, screen change, deployment, or `main` update.

