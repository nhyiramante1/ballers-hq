Changes required: independent High review of the complete consent submission; no integration or release acceptance.

# Cross-squad rating consent — consolidated implementation review

Reviewer: Codex New, High. Date: 2026-09-13.
Dispatch: current `origin/main:WORKPLAN.md`, swap at `7b1b75a`, latest `d3c1208`.
Source: `origin/codex-og/svs-cross-squad-rating-consent` at
`790a23940e76d412bc3a790358c9f6c7d9241af0` (runtime `29fb40c`).
Settled base: `origin/feature/squad-vs-squad` at `3d65eea`.
Review branch: `codex-new/review-svs-cross-squad-rating-consent`.

## Declared scope and verdict

Reviewed the complete 25-file submission: migration/schema/private contract, shared permission
and presentation rules, rating and profile transactions, detail projection, mock parity, Account
and rating-screen wiring, tests, and author evidence. This branch changes only this review and
reviewer regression witnesses in the two existing rating suites. No runtime fixes, harness changes,
test deletions, runner changes, integration, main publication, or production work.

**Return one cohesive correction, not separate file-by-file rounds.** P1 and P2 below are reproduced.
The accepted design's concurrency evidence gate is also still open. Passing original suites does
not close any of these boundaries.

## P1 — the new consent decision can admit a rating after its deadline

Location: `apps/web/src/server/rating/service.ts:122–138`; clock/window captured at `81–105`.

`now` is captured before both the match lock and sorted participant locks. `windowOpen` is computed
before `lockRatingInteraction`, then passed unchanged into the extended consent decision after that
potentially blocking acquisition. A request beginning before reveal can wait for a profile writer
(including the new consent transaction), acquire its locks at or after reveal, read opt-in true,
and still insert a rating and `rating.submitted` event. The outer deadlock retry only resamples on
another attempt; it does not resample after a successful, slow acquisition.

The pre-lock clock exists on the feature base too: this is an inherited timing hole in the shared
submission instrument, now reachable through the newly permitted cross-side write, not a claim
that OG introduced the original clock placement.

**Observed:** the reviewer witness obtains the actual SQL participant locks, advances Date to the
exact reveal boundary, and calls the unmodified submission without `args.now`. It resolves with
stars 4 and persists one rating plus one submission event instead of refusing. At +30 seconds,
before the +60-second deadline, the same control correctly succeeds. The exact-boundary case
fails three soft assertions. This is deterministic clock wiring evidence over disposable PGlite,
**not a two-session contention or database deadlock proof**.

Correction: retain explicit test clocks, but sample the production clock and re-evaluate the rating
window after the potentially waiting lock acquisitions, before the authoritative eligibility/write
decision. Keep the entire transaction retry boundary. Extend the witness to correction as well as
initial submission and preserve both before-deadline and exact-deadline controls.

## P2 — mock active-profile evidence disagrees with the server

Location: `packages/shared/src/mock/index.ts:806–823` and `1906–1918`.

The mock treats a roster user ID not in `deletedUserIds` as active account/profile evidence. It
does not require the viewer's profile fixture to exist. With the viewer retained on the played
roster but removed from `state.players`, an opted-in opponent is offered and a rating is stored.
The server instead requires both retained profile locks and both account rows. A missing profile
returns generic forbidden with no rating. This is a mock/degraded-state correctness discrepancy,
**not a demonstrated production consent bypass or a normal user deletion flow**; the ordinary mock
account-deletion path retains profile history and marks the user deleted.

**Observed:** one reviewer mock case fails at the capability, resolved write, and stored-row
assertions. Disposable-database missing-rater and missing-ratee profile controls both pass refusal.

Correction: require represented active profile/account evidence for both participants in mock
projection and submission, in addition to the existing deleted-user exclusion. Keep consent owned
by the ratee, and retain generic unavailable behavior. Cover absent profile and deleted historical
identity for either participant without inventing a second eligibility rule.

## Remaining acceptance evidence — serialization is not yet proven by the approved matrix

The independently accepted CV-190 revision-3 design (`d8a0787`, Third acceptance `7ed5cf2`) requires
controlled two-session commit-order cases for opt-out/rating, block/rating in both directions, and
rollback. It explicitly requires a separately reviewed test-only facility if PGlite cannot expose
those sessions. The submission supplies source-order guards and sequential opt-out/block tests,
and correctly admits the single-connection limitation. There is no controlled race evidence or
approved substitute in this submission. This review has not changed the harness or silently
waived that requirement.

Before acceptance, supply that evidence through the separately approved facility, or obtain an
explicit owner decision changing the evidence gate. Source guards show calls in the right textual
order; they cannot establish committed-state ordering or rollback under real contention. Also
reconcile the accepted independent mutation matrix with the supplied evidence: the author records
three probes (default, ratee preference, opponent block), not all of the required mutation domains.
Existing CV-189 tests can supply inherited domains if referenced with exact named failures; do not
rerun unrelated program benchmarks or broaden the production harness in this correction.

## Accepted portions / composition limits

- Schema and migration are internally consistent: false, not-null default, correct 0018 snapshot
  parent; the only metadata table change is the consent column. Fresh migrated profiles read false.
  Populated legacy-upgrade evidence is not inferred from fresh-instance tests.
- Omitted private wire consent and omitted match-player capability parse false. The shared
  permission requires `=== true`; only the ratee's preference controls a valid cross-side edge.
- Ordinary and valid same-side ratings retain permission independently of opt-in. Null/unrelated
  persisted squad sides refuse; current squad membership does not substitute for played identity.
- Server consent reads occur after sorted profile acquisition; consent PATCH locks its profile
  before updating. Rating/block/unblock reuse the established lock and rating uses the existing
  whole-transaction, bounded 40P01 retry. Account deletion's inverse order remains acknowledged.
- The public/player-list shapes omit raw consent. Opponent capability composes private facts
  server-side; the client requires capability true rather than deriving it from squad membership.
  Same-side presentation intentionally remains block-neutral, even when the write refuses, as
  specified by the accepted privacy design. Do not change it to mirror `canRate` exactly.
- The detail producer batch-loads account/block evidence; it does not query once per candidate.
  Accepted ratings survive opt-out; corrections recheck consent. Mixed-side ratings use the
  existing single quorum/reveal result, with no opponent-only aggregate or raw score/name pairing.
- Person path: **Profile → Account → CROSS-SQUAD RATINGS** sends a partial `/api/me` PATCH;
  **Home → Recent → Rate players** consumes the viewer capability. Account disclosure names
  rating impact and post-window rater names; generic empty copy does not reveal opt-out/block.
  Static composition proves card/disclosure presence, not a real-device interactive toggle test.
- Item 10's `viewerSquadId` is a different read-context responsibility from candidate permission.
  This review does not merge or sign off its author's item-10 code. The screens stack still owns
  removing its temporary own-side filter after accepted backend assembly.
- Mock completed-status timing on this isolated base is not the server's complete 24-hour policy.
  Item 10 contains separate clock/lifecycle corrections. Integration must retain them when composing
  mock consent projection/submission; this review does not treat stored `completed` as live-clock proof.
- Migration 0019 collision is **not returned as a finding**, per dispatch. Item 10 keeps 0019/0020;
  the merge seat regenerates consent as 0021 after acceptance. Never overwrite either journal chain.

## Validation and reproducibility

Local Node `v24.16.0`, Vitest `4.1.10`; no installs/builds/previews. The dependency junction targets
the existing Campus Ball checkout; temporary aliases resolve all shared/db exports to **this review
worktree**, avoiding a false green against another checkout. The temporary Vitest overlay imports
the committed config and prepends exact export aliases to each existing project, leaving settings
and database worker count unchanged. Removed overlays are reproducible with the recipe below.

- Original author witnesses independently rerun: **11 files / 192 passed**, 16.47 seconds,
  with **5 reviewer witnesses deliberately excluded** using `--testNamePattern '^(?!.*review witness)'`.
  This is explicitly not a green result for the augmented suites as a whole.
- Reviewer clock/mock execution: **2 failed / 1 passed / 39 skipped**, 4.13 seconds, before adding
  the two missing-profile database controls. Six soft assertion failures across the two failing cases.
- Additional database profile controls: **2 passed / 24 skipped**, 3.79 seconds.
- Four scoped source-local TypeScript checks (shared/server/mobile/database): exit 0.
- Collection parity: **217 files**, exact. Witnesses extend existing files; no collection/lane change.
- Build-18 wire guard: **21 tests pass** in the original set, no frozen baseline edits.
- Source/snapshot and diff hygiene checks pass. No full release suite ran because acceptance is held.
- Retained tooling failures: first sandboxed Vitest/parity launches failed with EPERM and were rerun
  with subprocess permission; plain DB typecheck could not resolve the junction's shared exports
  and passed with source-local paths. Initial 10-file run passed 171 but misspelled the Build-18
  file argument; the corrected **11-file / 192** run above includes the actual guard. The temporary
  extensionless Vite config-import future-loader warning was not suppressed or called a test error.

Original selected files:

```text
packages/shared/src/rating/index.test.ts
packages/shared/src/rating-consent-contract.test.ts
packages/shared/src/mock/rating.test.ts
packages/shared/src/mock/update-profile.test.ts
apps/web/src/server/rating/service.test.ts
apps/web/src/server/rating/service.database.test.ts
apps/web/src/server/player/service.test.ts
apps/web/src/server/player/update.database.test.ts
apps/mobile/src/view-models/rating.test.ts
apps/mobile/src/screen-tests/reachability.test.tsx
packages/shared/src/build-18-wire.test.ts
```

Execute `node node_modules/vitest/vitest.mjs run --config vitest.review-local.config.ts` with those
literal files and `--no-file-parallelism`. For the original set, append the exclusion above.
For reviewer cases, select the existing mock/rating database files and
`--testNamePattern 'review witness'`; **expect the two failures until corrected**.

Temporary config recipe:

```ts
import base from "./vitest.config";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
const local = ["shared", "db"].flatMap(name => {
  const manifest = JSON.parse(readFileSync(resolve("packages", name, "package.json"), "utf8"));
  return Object.entries(manifest.exports).map(([key, target]) => ({
    find: new RegExp("^@campus-ball/" + name + (key === "." ? "" : key.slice(1)) + "$"),
    replacement: resolve("packages", name, target as string),
  }));
});
export default { ...base, test: { ...base.test, projects: base.test!.projects!.map(project => {
  if (typeof project === "string") throw new Error("Unexpected project reference");
  const prior = project.resolve?.alias ?? [];
  const alias = Array.isArray(prior) ? prior : Object.entries(prior).map(([find, replacement]) => ({ find, replacement }));
  return { ...project, resolve: { ...project.resolve, alias: [...local, ...alias] } };
}) } };
```

Typecheck overlays extend each committed package config and map `@campus-ball/shared` to
`./packages/shared/src/index.ts`, shared wildcard to `./packages/shared/src/*`, db to
`./packages/db/src/index.ts`, and db wildcard to `./packages/db/src/*`. Retain web/mobile `@/*`
and mobile asset paths relative to the root. Server includes server/API `.ts` only and disables
incremental output; other checks inherit their include sets. Run the existing TypeScript binary
with `--noEmit -p <overlay>`. Collection command is `node scripts/test-collection-parity.mjs`.

## Handoff

Next owner: Codex OG, Sol High — correct both reproduced boundaries and return one cohesive
submission with the reconciled evidence package. Reviewer: Codex New or an owner-designated
independent High seat. Blocker before acceptance: failing reviewer witnesses and the unresolved
controlled-concurrency evidence gate. Following-stage gate: independent acceptance, item-10/screens
assembly, regenerated migration 0021, and the designated merger's single full release check.
Main, Build 18, production migrations, and deployment retain all owner release gates.
