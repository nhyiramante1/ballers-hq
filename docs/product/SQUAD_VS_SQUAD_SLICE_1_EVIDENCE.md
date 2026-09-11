# Squad vs Squad Slice 1 — Persistence and Contract Evidence

Date: 2026-09-11

Author: Codex New, Sol high

Branch: `codex-new/svs-slice-1-persistence`

Base: `origin/feature/squad-vs-squad` at `bd426f3`

## Delivered boundary

This slice implements only the accepted persistence and future-wire foundation:

- `matches.away_squad_id`, `matches.away_squad_accepted_at`, and
  `matches.away_squad_declined_at`;
- `match_players.squad_id`;
- the two squad foreign keys, invitation-response exclusivity check, and lookup indexes;
- additive match, viewer-capability, roster-side, request, and dedicated-create contract shapes;
- mock response parity for ordinary, pending, and accepted matches; and
- focused database and contract evidence.

The four columns are nullable. Migration `0018_squad_vs_squad_persistence.sql` contains exactly four
`ADD COLUMN` statements and no `UPDATE`, default, or not-null rewrite. It was executed only through
the disposable PGlite test harness. No production or shared database, preview, deployment, or build
18 baseline was touched.

`TEAM_MODE` remains exactly `none | auto | draft`. Squad matches continue to use `teamMode: "none"`;
future clients identify the mode from non-null `awaySquad`. The existing ordinary-create contract is
unchanged. The dedicated future create contract requires both `homeSquadId` and `awaySquadId`, so an
older server rejects the missing route rather than silently stripping an opponent.

The public response adds `guestSquadChoices` because the accepted public tap-in rule needs only the
eligible squad ids and names, without exposing membership or controller state. Ordinary and declined
matches expose no choice, pending exposes home, and accepted exposes home plus away.

## Compatibility and mock parity

Older response bodies parse with deterministic additive defaults:

- `awaySquad` and `opponentResponse` become `null`;
- each player `squadId` becomes `null`;
- all three new viewer capabilities become `false`; and
- public `guestSquadChoices` becomes an empty array.

Legacy request bodies remain valid: `{ rsvp }`, public `{ name }`, and controller-add `{ name }`.
Each may additionally carry an optional UUID `squadId`; non-UUID values are rejected. Existing route
tests now compare their returned body with the schema-parsed legacy fixture, making the intentional
defaults explicit while retaining exact stripping of non-contract fields.

The mock recomputes the away squad reference from current fixture state, preserves roster side ids,
emits the new summary fields and viewer defaults, and derives public side choices from invitation
state. This slice does not implement invitation actions, authorization, visibility, or roster-write
semantics; those remain later slices.

## Test collection

The required `*.database.test.ts` name was not previously included for tests under `packages/db`.
`vitest.config.ts` now collects that suffix in the serialized `database` project and excludes it from
`packages-fast`, while retaining the historical `packages/db/src/testing.test.ts` exception.
Collection parity reports **211 files**, each collected exactly once. This lane change is part of the
high-risk review boundary.

## Clean validation

The literal `pnpm test:fast` command could not start in this isolated worktree because pnpm refused
the read-only dependency junction and attempted its dependency-status install check. No dependency
was installed or changed. Local untracked workspace-package junctions were then added so the branch's
own package sources resolved, and the exact underlying commands were run directly:

| Check | Result |
|---|---|
| `vitest run --project=packages-fast --project=mobile-fast --project=web-fast` | 184 files, 1,831 tests passed in 8.54 s |
| `vitest run --project=database` | 27 files, 277 tests passed in 68.39 s |
| `node scripts/test-collection-parity.mjs` | 211-file parity passed |
| shared package `tsc --noEmit` | passed |
| database package `tsc --noEmit` | passed |
| focused Build 18 wire guard plus new contract tests | 26 tests passed |
| focused new PGlite migration file | 5 tests passed |

No full release suite was run; the independent review/merge seat owns that gate.

## Mutation matrix

Each probe was applied individually, produced the intended red result, and was restored before clean
validation.

| Removed boundary | Observed red evidence |
|---|---|
| `matches.away_squad_id` foreign key | invalid away squad insert resolved instead of rejecting with PostgreSQL `23503` |
| `match_players.squad_id` foreign key | invalid roster-side insert resolved instead of rejecting with PostgreSQL `23503` |
| accepted/declined exclusivity check | a row with both response timestamps inserted instead of rejecting with `23514` |
| optional RSVP `squadId` | legacy `{ rsvp: "in" }` failed parsing because `squadId` was missing |
| optional guest-tap-in `squadId` | legacy public `{ name }` failed parsing because `squadId` was missing |
| optional controller-add `squadId` | legacy controller `{ name }` failed parsing because `squadId` was missing |
| both lookup indexes removed | catalogue query returned no named indexes instead of both expected access paths |
| same index names on old columns | catalogue returned `match_id,user_id` and `squad_id`, not the required `match_id,squad_id` and `away_squad_id` definitions |

The clean tree restores every probed boundary. The migration tests additionally inspect all four
column names, types, nullability, and the absence of a backfill/default/not-null rewrite.

The reviewer identified that the original lookup-index assertion proved names but not definitions.
The corrected assertion joins `pg_index` and `pg_attribute` and compares each name with its exact
ordered column list. Codex Third's same-name/wrong-column mutation was replayed verbatim and now
fails with both incorrect definitions visible in the assertion diff.

## Review gate

Codex Third must review this complete slice at Sol high, including the generated migration snapshot,
wire defaults, public choice shape, lane assignment, mutation evidence, and false-green risks. After
acceptance, merge into `feature/squad-vs-squad`, never directly into `main`. Production migration,
preview flow, deployment, and release integration remain prohibited until the release owner clears
the Build 18 gate.
