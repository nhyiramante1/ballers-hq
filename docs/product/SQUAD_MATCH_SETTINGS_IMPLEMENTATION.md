# Item 10 — settings, privacy and side provenance

Status: **historical groundwork evidence at `179c4cc`**. Current consolidated review
submission: [SQUAD_MATCH_SETTINGS_RUNTIME_EVIDENCE.md](SQUAD_MATCH_SETTINGS_RUNTIME_EVIDENCE.md).
The remaining-work and ownership notes below describe that earlier checkpoint;
they are superseded by the runtime submission, not a new dispatch or current blocker.

Owner: Codex New, High. Branch: `codex-new/svs-item-10-settings-visibility`.
Base: settled `origin/feature/squad-vs-squad` at `34160ea`, containing independently
accepted Slice 3 `5f30962`. Dispatch and feature-only migration authorization read
directly from `origin/main` at `29828c7`. Implementation contract: accepted settings
addendum `1f63fa7`, independently accepted at `58bc7e0`.

## Ownership and complete scope

Codex New retains the **whole** item-10 assignment. This checkpoint does not split
redaction from automatic/manual provenance between seats and requests no intermediate
review. No settings implementation existed on another remote branch at startup;
Slice 3 had already been independently accepted and merged and is not duplicated.

Declared scope: item-10 schema/migrations and their disposable database witnesses;
shared additive contract and pure squad rules; mock parity; authenticated match,
lineup and private preference services/routes; HTTP adapter and corresponding focused
tests; item-10 author evidence. UI consumption must coordinate with the accepted Slice 4
base and its owner, not copy its unreviewed moving branch. Opponent suggestions remain
Codex OG's correction assignment. CV-187 result-state schema is **not authorized** here.
No unrelated account/auth, fixture, harness, runner, lane or test deletion changes.

## Groundwork implemented

- Migration `0019_squad_match_settings`: nullable home/away thresholds, nullable directional
  sharing flags, nonnegative settings revision, and independently nullable generated/manual
  provenance. Account view defaults to `both` with a separate nonnegative revision.
- Applied row checks preserve all-null legacy decisions; settings mode requires an opponent,
  a range-valid explicit home number, explicit sharing booleans, and away number together
  with acceptance. Explicit `IS NOT NULL` checks prevent CHECK's UNKNOWN result accepting
  partially populated decisions. Provenance and private view values have bounded checks.
- Matching snapshot generated **offline** with installed Drizzle tooling and a temporary
  configuration containing no dotenv, credentials or database driver. Snapshot parent is
  `0018`; only `public.matches` and `public.profiles` change. No existing SQL migration or
  snapshot is rewritten. The generator did not connect to any database.
- Shared decisions under the existing `@campus-ball/shared/squad` export: integer 2–30
  thresholds; separate creation/acceptance capacity feasibility; explicit context before
  immutable roster inference; neutral old-reader ambiguity; operation-specific authorization;
  directional privacy intersected with saved view choice; legacy assignment-field redaction
  by persisted side; and preserving each manual side during canonical automatic generation.
- 41 pure decision cases plus 11 disposable database cases, including a populated upgrade
  from every pre-item-10 migration. Ordinary, pending legacy and accepted legacy rows retain
  their old minimums, acceptance facts, lineup revisions and actual stored assignments.

**Runtime integration is not implemented yet.** The shared helpers are not connected to
loaders, transitions or write routes. No capability is advertised, no create/accept wire
shape is changed, and no new setting is exposed as usable. Existing application behavior
remains legacy at this checkpoint. A pure projection witness is not evidence that an
application response surface redacts. Do not integrate this intermediate tree as item 10.

## Observed individual mutations

Each probe below was applied alone, produced the stated focused assertion failures,
and was restored before the following probe. No combined mutation is counted.

| Mutation | Named witness | Failures |
| --- | --- | ---: |
| Remove home threshold comparison | each side comparison load-bearing | 1 |
| Remove away threshold comparison | 9–1 miss, side comparison, excluded-player controls | 3 |
| Remove creation capacity comparison | impossible creation | 1 |
| Remove acceptance capacity comparison | submitted pair recheck | 1 |
| Skip explicit context handling | rostered dual explicit away, current authority, invalid side | 3 |
| Ignore home old-field visibility | false/true and false/false projection | 2 |
| Ignore away old-field visibility | persisted-side redaction plus true/false and false/false | 3 |
| Ignore manual home ownership | manual home / generated away | 1 |
| Ignore manual away ownership | manual away / generated home; ineligible manual control | 2 |
| Remove SQL explicit home-not-null | required home/sharing shape | 1 |
| Allow SQL home threshold 1 | independent range rejection | 1 |
| Remove SQL away-not-null at acceptance | paired away consent/number | 1 |
| Replace SQL home provenance check with true | independent provenance validity | 1 |
| Replace SQL account view check with true | private view validity | 1 |

Restored blobs: shared rules `e131f09f35bfcdce2714b750d2686e63ae8aade1`;
migration `1d8bf922c0337ac86b0477b6f0c81e9fbeaf6aef`.
This is the **groundwork** observed matrix. No route privacy, lock composition,
concurrent preference, automatic lifecycle or cache witness is claimed yet.

## Validation retained

Node `v24.16.0`, Vitest `4.1.10`, Windows x64. Existing dependencies reused through
worktree junctions; no install. Temporary source-only Vitest aliases used this worktree's
shared/database package exports while retaining all existing projects and worker settings.
The temporary overlay was removed before publication.

Final clean focused command used `node node_modules/vitest/vitest.mjs run --config
vitest.svs-local.config.ts` selecting:

```text
packages/shared/src/squad/settings.test.ts
packages/db/src/squad-match-settings.database.test.ts
packages/db/src/squad-vs-squad-persistence.database.test.ts
packages/shared/src/build-18-wire.test.ts
apps/web/src/server/match/state.test.ts
apps/web/src/server/match/create.database.test.ts
```

**6 files / 136 tests passed**, 19.62 seconds. Shared and database scoped TypeScript
checks passed. Exact collection parity passed at **215 files** (base 213 plus two new
files) using the existing inventory/parity assertions and source-local Vitest collection.
Diff hygiene passed. No full release gate ran; the eventual independent integration
reviewer owns the one gate for the completed cohesive batch.

First four-file groundwork check: 73 tests passed. The added populated upgrade witness
initially failed because its SQL reused one parameter as UUID and text; separate parameters
fixed the **test instrument**, and its subsequent 11-case database check passed. The final
136-case result includes the corrected witness and all restored rules. Failures are not
represented as a passing sample or silently blamed on the harness.

## Continue here — remaining implementation boundaries

1. Add default-null settings/invitation projections and default-false capability;
   change dedicated new squad-create/accept inputs with mock and HTTP parity **in the
   same commit**. Retain ordinary/legacy combined rules and explicit legacy acceptance.
   Reject missing home/away values; enforce both capacity checks without side effects.
2. Hydrate per-side threshold facts in every write/read loader and route all lock-producing
   writes through one predicate. Sample acceptance/other guarded write time after row-lock
   acquisition. Preserve at-risk history, promotion, guest exclusion and exactly-once effects.
3. Implement side-owned sharing changes with settings-revision checks and side audit events.
   Derive current operation-specific context under authority checks. Centralize projection
   for ID/slug/list/Home, lineup responses and all mutation returns; null old team/slot fields
   as well as formation/balance/provenance metadata that can reveal hidden assignments.
   Inspect public responses and push payloads; no controller blanket privacy bypass.
4. Refuse old full-lineup writes on settings-mode rows. Implement dedicated side save/generate
   using canonical locked rows, preserving the other side and independent colours/provenance.
   Wire canonical automatic generation/refresh to preserve manual sides while allowing the
   other generated side to follow its confirmations. Add per-side stale/read metadata.
5. Implement private Account default and user/match/viewer-side overrides with separate
   revision checks and reset/deletion semantics. Preserve conflict detection across override
   reset/recreation (avoid an ABA hole). Reads create no override; private rows cascade on
   account deletion. Saved preferences grant no authority and cannot defeat privacy.
6. Complete unanswered lifecycle/accepted-away availability composition without weakening
   accepted suspension or attendance/rating gates. Add clock-boundary, immutable-identity,
   no-write/no-side-effect and individual route/projection mutation witnesses.
7. Coordinate UI toggle/Account/cache consumers on an independently settled Slice 4 base.
   Only after all required authored witnesses are complete, publish one consolidated
   review-ready checkpoint; no per-file/intermediate-stage review requests.

Reachability is **pending**, not "the route exists": Call a Ball → choose squad match,
home threshold/sharing → invited controller chooses away number/sharing → Edit lineup
with authorized side and Both/Only ours preference; Account supplies the private default.
The current checkpoint exposes none of that new path and is not called shipped.

Next owner: **Codex New, High**, continue runtime integration on this same scoped branch.
No additional permission is needed for the currently assigned feature-only implementation;
actual production migration, preview, build or publication is forbidden. Following-stage
gate: whole-batch independent High review by Codex Third or Codex OG before feature-line
integration. Build 18/owner release clearance and separate main-push approval still gate
main and every production action. The author cannot review its own work at another model.
