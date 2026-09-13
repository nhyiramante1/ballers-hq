Independently accepted for feature-line integration by Codex Third at `5d2d3f7`. UI assembly is not shipped.

# Item 10 — consolidated runtime submission

Author: Codex New, High. Branch: `codex-new/svs-item-10-settings-visibility`.
Final source tree: `7a4718f3978834120533d4923d55d16d40e432ee`.
Item-10 source commit: `45721972af666b29d8efedc3641d22a456f4480d`.
Settled feature base included: `3d65eea`; latest merge `7a4718f` includes the
earlier accepted suggestions refresh `c01116d` from `6a8a630`.
Latest dispatch read directly from `origin/main:WORKPLAN.md`: `f820ff8`.
Feature-only migration authorization: `29828c7`. Accepted addendum: `1f63fa7`,
independent acceptance `58bc7e0`. The three last-run must-land boundaries at
`9ace89c` are implemented together: all-surface redaction, per-side provenance,
and durable read-side identity.

## Ownership, integration and remaining product path

No takeover or completed item-10 implementation appeared on another remote at resume.
Groundwork `179c4cc`, runtime `e50c91d`, accepted-feature merge `c01116d`, and
completed runtime evidence `4572197` are one submission, not separate review rounds.
The shared contract and matching mock API changed in the same implementation commits.

Accepted Slice 3 `5f30962` was already in base `34160ea`; it is not duplicated.
Opponent suggestions `ef3b53d` were independently accepted at `4022b25` and
integrated into feature `6a8a630`. This branch takes that settled base. The three
textual overlaps in HTTP adapter, mock API and match service retain the accepted
suggestion methods while preserving item-10's explicit acceptance input. Their
combined six-file check passed 88 tests. No suggestion ranking change is authored.

Slice 4's sequenced acceptance `59724d6` of `b7ae7ac` does not authorize its
known away-identity defect or pre-accept item 10. No moving screen stack, rating stack,
or unreviewed demo world is imported. Latest main
explicitly assigns the one-sided editor, slanted pitch card reuse and matchup
presentation to Claude OG; those are not duplicated here. CV-187 is authorized but
still queued behind item 10, not assigned to this run. Test efficiency remains parked.

Final publication verification discovered accepted title consolidation had advanced
the feature line to `3d65eea`. This branch then merged that exact accepted base
without conflicts. Server/shared half `b9490b3` is independently accepted at
`2816f4f`; no new title/recipient semantics are authored here. Its shared test is
included in the final refreshed checks. Latest main also assigns per-person global
cross-squad rating consent to **Codex OG, High**, explicitly excluding item-10
settings/privacy/viewer identity. That future policy is not implemented or blocked
by this branch: current default same-side rules remain regression controls until
accepted consent-aware code replaces them. Coordinate its migration journal with
item-10's `0019`/`0020` at integration; do not collide or silently rewrite them.

A real person's intended path remains: **Call a Ball → squad match → submit home
threshold/sharing → invited controller submits away threshold/sharing → Edit lineup
with explicit authorized side → Both / Only ours / Use Account default**. Account
provides the private default; Home refetches after changes. This branch supplies the
contract, HTTP methods, authenticated endpoints and server/mock decisions for that
path. **It does not wire the screen controls or claim the feature is reachable/shipped.**
After independent backend acceptance, the screen owner must consume the new inputs,
capability, durable identity, view and revisions; invalidate user/side caches; and
invert the temporary known-defect banner assertion. The stored view-switch/Account
controls and cache consumers remain genuine UI assembly work. Own-only geometry and
side-restricted drag presentation belong to the screen owner, not a second backend rule.

## Implemented runtime boundaries

- **Threshold and consent:** dedicated new creation requires explicit home 2–30 and
  checks home+2 against total capacity before effects. Settings-mode acceptance
  requires explicit away 2–30 and rechecks the submitted sum under lock. Away number,
  consent, sharing and positive combined compatibility minimum commit atomically.
  Missing or infeasible choices leave consent, roster and events unchanged. Ordinary
  creation is unchanged; nullable legacy rows keep their combined minimum plus
  one-confirmed-per-side floor, without inferred consent or guessed halves.
- **Assurance composition:** read and write loaders hydrate both numbers into the
  common lock predicate. RSVP, approval and role transitions preserve first-lock
  history and recovery behavior. A database role write at 9 home / 1 away proves
  total 10 does not satisfy 7/3; 9/3 and claimed roles subsequently lock. Pending
  unverified guests do not satisfy a side threshold.
- **Clock:** acceptance, decline and conversion sample production time after the
  actual loader lock; dedicated side/sharing writers sample after match lock.
  Exact-kickoff rejection produces no consent, timestamp, roster or event changes.
  The probe advances a fake Date immediately after the real PGlite loader acquires
  its lock; it is not a multi-process concurrency measurement.
- **Durable identity:** `viewer.viewerSquadId` is derived from live operation-specific
  authority and immutable roster side, independently of `canRespondForAwaySquad`.
  Away controllers with no RSVP row retain their side while pending, accepted,
  declined or expired. Explicit authorized choice precedes roster inference but
  does not alter roster/rating identity. Unrostered dual reads remain neutral with
  `sideSelectionNeeded`; invalid choices refuse, never fall back.
- **One projection:** ID, slug, list/Home and all service mutation returns use the
  same outbound boundary. Hidden old `team`/`lineupSlot` fields become valid
  nulls; position preferences and rating metadata are removed for hidden rows.
  Verified roster identities/counts and attendance are not falsified. Pending web
  guests retain the stricter side-controller visibility. Hidden provenance is null,
  old generated/stale metadata depends only on visible assignments, and both-hidden
  colour fallback is deterministic rather than an oracle for a hidden palette.
  Neutral reads have no controller blanket bypass.
- **Public and notification boundary:** public guest preferred positions respect
  each side's share flag even for authenticated callers; public responses contain
  no private context, preference or assignment metadata. Existing push composers
  and new lineup audit payloads were inspected: they contain generic copy,
  revisions/side IDs, not slots/formations. Dedicated side writes select only own
  notification recipients. The retained push suite is a regression control;
  no real APNs request, delivery or exhaustive push-mutation claim is made.
- **Owned edits and automatic work:** new side save/generate require explicit side,
  lineup revision and settings revision; validate only that side; reject crossing
  fixed home-A/away-B or incomplete/duplicate slots; and leave the other side's
  entire persisted rows unchanged. Old full-lineup writers refuse settings-mode
  rows while retaining ordinary/legacy behavior. Canonical lock/provisional work
  still generates internally for both sides but merges each manual side unchanged.
  Editing one side does not freeze the other generated side's refresh. Existing
  team colours are preserved byte-for-byte by dedicated writers; this API does
  not introduce a new colour editor.
- **Private choices:** account default and actual user/match/side override rows resolve
  override → account → both, then intersect with sharing. Forced own-only does not
  overwrite the saved choice. Explicit Both survives a later Account change; reset
  deletes the row. A profile-owned preference revision serializes defaults and
  overrides, survives reset/recreation, and rejects stale devices without ABA.
  It is deliberately conservative: another match's preference change can also
  stale a save. Reads create no rows, including a never-opened match in Home.
  `viewer.lineupView` and `lineupPreferenceRevision` carry the same resolved
  choice to feed/Home without per-card preference requests. Ordinary values are
  null. Current user/side authority is rechecked; preferences cannot grant it.
  Actual account deletion cascades private rows. Public player cards omit account
  mode/revision; private profile advertises the additive capability.
- **Unanswered home lifecycle:** derived invitation state closes/unconfirms at kickoff,
  remains live until scheduled end, then completed/settled under existing reveal.
  Post-kickoff unaccepted-away unavailability no longer blocks home history/check-in/
  attendance/rating, but identifying/assignment metadata remains redacted and
  accepted-away suspension refusal remains intact. A never-locked zero-check-in
  game produces no no-shows, ratings or profile/reliability change. Real home
  check-ins and checked-in home rating controls remain usable; away ingress is not
  fabricated. Mock read and rating/attendance guards use the derived squad lifecycle,
  with settings-mode's 24-hour rating deadline. Its inherited inclusive check-in
  close was aligned to the server's strict scheduled end.

## Persistence, compatibility and preserved scope

Groundwork storage/range/NULL/legacy upgrade evidence is retained in
[SQUAD_MATCH_SETTINGS_IMPLEMENTATION.md](SQUAD_MATCH_SETTINGS_IMPLEMENTATION.md).
Its 14 individual groundwork probes are historical evidence, not replayed runtime
probes. The completed source retains its 41 pure and 11 migration/storage witnesses.

Migration `0019` changes only feature match/profile settings; additive `0020`
creates private `lineup_preferences` with user/match/squad cascade references,
unique user/match/side identity and bounded mode. Snapshot generation was offline,
using installed Drizzle tooling without dotenv, credentials or database connection.
The populated pre-item-10 upgrade witness applies both migrations and proves
existing actual assignments, minimums, acceptance and revisions survive unchanged.
Snapshot `0020.prevId` matches `0019.id`; its sole added table is
`public.lineup_preferences`, with all 20 existing table descriptions unchanged.

No test file or named accepted case is deleted. Dedicated creation fixtures now
submit home minimum, and settings-mode acceptance fixtures submit away minimum.
The named legacy total-plus-side-floor witness explicitly seeds NULL settings so
it continues testing the surviving legacy input partition, not guessed new halves.
No MATCH_STATUS/TEAM_MODE/RSVP/TEAM/POSITION/ERROR_CODE or old opponent enum widens.
The frozen Build-18 guard, runner, lane classification, manifests and lockfile are
unchanged against accepted feature base. Schema/migrations are feature-only;
no harness, fixture factory, transaction architecture or database concurrency changes.

## Observed runtime mutations

Evidence-only correction after Third's independent review: the server projection
bypass fails the three privacy-sensitive share combinations. Fully shared true/true
correctly remains green; the earlier count of four was incorrect. This changes no
runtime code or distinct-mutation count. Other rows retain the author's historical
results; this note does not claim Third independently replayed every row.

Every row was applied alone, run against the named focused witness and restored
with `apply_patch` before the next. These are observed assertion failures, not
prospective reviewer homework. One initial hydration probe survived; its correction
is recorded below. The original check-ins/rating/no-show guards remain production
code, not permanent harness changes.

| Individual mutation | Source; focused witness pattern | Failed tests |
| --- | --- | ---: |
| server outbound projection bypass | `apps/web/src/server/match/service.ts`; `redacts ID/slug` | 3 |
| mock outbound projection bypass | `packages/shared/src/mock/index.ts`; `projects every directional` | 4 |
| home directional sharing bypass | `packages/shared/src/squad/settings.ts`; `redacts ID/slug` | 2 |
| away directional sharing bypass | `packages/shared/src/squad/settings.ts`; `redacts ID/slug` | 2 |
| read identity tied to acceptance | `apps/web/src/server/lineup/context.ts`; `retains away controller identity` | 3 |
| explicit read context ignored | `packages/shared/src/squad/settings.ts`; `uses explicit authorized context` | 1 |
| membership grants side write | `packages/shared/src/squad/settings.ts`; `scopes side save/generate` | 1 |
| side writer clears opposing roster | `apps/web/src/server/lineup/service.ts`; `scopes side save/generate` | 1 |
| manual home overwritten by automatic | `packages/shared/src/squad/settings.ts`; `preserves manual home` | 1 |
| manual away overwritten by automatic | `packages/shared/src/squad/settings.ts`; `preserves manual away` | 1 |
| one manual side freezes both refreshes | `apps/web/src/server/lineup/service.ts`; `preserves manual` | 2 |
| side settings revision ignored | `apps/web/src/server/lineup/service.ts`; `changes sharing atomically` | 1 |
| saved override loses precedence | `packages/shared/src/squad/settings.ts`; `resolves account/explicit/reset` | 1 |
| preference side authority bypass | `apps/web/src/server/lineup/preferences.ts`; `resolves account/explicit/reset` | 1 |
| reset revision permits stale recreation | `apps/web/src/server/lineup/preferences.ts`; `resolves account/explicit/reset` | 1 |
| creation capacity guard bypass | `apps/web/src/server/match/service.ts`; `requires explicit numbers` | 1 |
| acceptance capacity sum bypass | `apps/web/src/server/match/service.ts`; `requires explicit numbers` | 1 |
| acceptance samples pre-lock clock | `apps/web/src/server/match/service.ts`; `samples acceptance time` | 1 |
| conversion samples pre-lock clock | `apps/web/src/server/match/service.ts`; `samples convert time` | 1 |
| persisted side thresholds not hydrated (corrected write witness) | `apps/web/src/server/match/repository.ts`; `hydrates independent asymmetric` | 1 |
| never-locked attendance skip removed | `apps/web/src/server/match/attendance.ts`; `keeps unconfirmed home history` | 1 |
| unchecked rater admitted to rating window | `apps/web/src/server/rating/service.ts`; `retains home check-ins` | 1 |
| unchecked ratee gate removed | `packages/shared/src/rating/index.ts`; `retains home check-ins` | 1 |
| exact kickoff confirmation not expired | `apps/web/src/server/match/service.ts`; `uses one response clock` | 1 |
| public home position redaction bypass | `apps/web/src/server/match/guest.ts`; `redacts ID/slug` | 2 |
| public away position redaction bypass | `apps/web/src/server/match/guest.ts`; `redacts ID/slug` | 2 |
| hidden provenance contributes old generated metadata | `packages/shared/src/squad/settings.ts`; `derives old generated/stale/colour` | 1 |
| degraded mock loses canonical away redaction | `packages/shared/src/mock/index.ts`; `redacts an unavailable unanswered` | 1 |
| mock rating write trusts stored lifecycle | `packages/shared/src/mock/index.ts`; `uses derived unanswered lifecycle` | 1 |
| mock rating deadline inclusive | `packages/shared/src/mock/index.ts`; `uses derived unanswered lifecycle` | 1 |
| mock check-in remains open at end | `packages/shared/src/mock/index.ts`; `closes mock check-in` | 1 |
| Home/feed omits resolved view choice | `packages/shared/src/squad/settings.ts`; `resolves account/explicit/reset` | 1 |

The initial **write-loader side-threshold hydration** probe passed because the
asymmetric case only performed writes after away was sufficient; its first
assertion reached the separate read loader. The strengthened case now claims a
role while 9/1 is insufficient, proves no historical lock/event is invented, then
checks the successful 9/3 lock and recovery. Repeating that same probe fails 1 case.
Do not count its first green run as evidence of safety.

Removing the never-locked skip is caught by the required `never_locked` reason;
the independent missing-snapshot fallback still prevents fabricated attendance in
that probe. Removing the rater's window check changes the public refusal from
`rsvp_closed` to `forbidden`; the independent interaction guard still refuses
an unchecked rater. Those rows prove the named admission/error boundary, **not**
that the single mutation admitted a no-show or rating. Removing the ratee guard
does admit an unchecked target and is caught by the rejected-write witness.

## Validation and retained failures

Node `v24.16.0`, Vitest `4.1.10`, Windows x64, existing installed dependencies.
Disposable migrated PGlite only. No build, preview, live database, install, deployment,
production write or `main` publication. Scoped TypeScript checks shared/database/
server/mobile all exit 0. Database project remains `maxWorkers: 1`; project/lane
settings and collection globs are unchanged.

Final accepted-base targeted result: **31 files / 494 tests passed in 66.86s**,
including the unchanged Build-18 guard **21/21**. The three new runtime suites
contain 27 database, 21 mock and 9 route cases. The mutation matrix records **32
distinct killed mutations**; 33 probe executions include the initial hydration
survival and its corrected replay. No unhandled error or empty collection is
represented as success.

Exact collection parity is **221 files**: accepted feature 216 + five new item-10
files (shared settings, migration/storage, mock settings, database composition,
route composition). Lanes: packages-fast 41, web-fast 87, mobile-fast 62, database 31.
No duplicate, missing or unexpected collected path; classification drift 0.
The five live-Neon files remain outside configured projects and were not run.
Collection is not execution or a full release result.

The final selected set is run by `node node_modules/vitest/vitest.mjs run --config
vitest.svs-local.config.ts` with exactly these file arguments:

```text
packages/shared/src/squad/settings.test.ts
packages/db/src/squad-match-settings.database.test.ts
packages/db/src/squad-vs-squad-persistence.database.test.ts
packages/shared/src/build-18-wire.test.ts
packages/shared/src/squad-vs-squad-contract.test.ts
packages/shared/src/match-title/index.test.ts
packages/shared/src/mock/{squad-settings,index,lineup,match-by-slug,host-actions,add-player,remove-player,guest-tap-in,rating,vouch,update-profile}.test.ts
apps/web/src/server/lineup/{squad-settings.database,routes,service.database}.test.ts
apps/web/src/server/match/{state,create.database,rsvp.database,guest.database,check-in.database,attendance}.test.ts
apps/web/src/server/rating/service.database.test.ts
apps/web/src/server/push/match-events.database.test.ts
apps/web/src/server/player/service.test.ts
apps/web/src/server/account/delete.database.test.ts
apps/mobile/src/lib/http-match-api.test.ts
```

Brace groups above enumerate actual file arguments; do not pass an unexpanded brace
expression in PowerShell. Temporary source-local aliases resolve each shared/db
package export from **this worktree**, not the dependency junction's older checkout.
The overlay imports the existing Vitest config, prepends exact export aliases to
each project, and retains every project/test setting. Typecheck overlays similarly
map `@campus-ball/shared/*` and `@campus-ball/db/*` to local sources while
retaining each package's tsconfig; the server overlay includes server and API routes.
These temporary configs are removed before push; no runner configuration is authored.

For a junction-backed review worktree, recreate the temporary Vitest overlay at its
root with the following source (normal independently linked worktrees need no alias
workaround):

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

Scoped TypeScript overlays extend the local shared/web/mobile tsconfig respectively,
and use root-relative paths for `@campus-ball/shared` →
`./packages/shared/src/index.ts`, `@campus-ball/shared/*` →
`./packages/shared/src/*`, `@campus-ball/db` → `./packages/db/src/index.ts`,
and `@campus-ball/db/*` → `./packages/db/src/*`. Preserve web `@/*` →
`./apps/web/src/*`, mobile `@/*` → `./apps/mobile/src/*` and mobile `@/assets/*`
→ `./apps/mobile/assets/*`. The server overlay includes
`apps/web/src/server/**/*.ts` and `apps/web/src/app/api/**/*.ts`; shared and
mobile inherit their original include sets. Run `node node_modules/typescript/bin/tsc
--noEmit -p <overlay>` for each and `-p packages/db/tsconfig.json` for database.
Do not launch a build or an install to resolve aliases. The Vitest overlay's existing
extensionless config import produced a Vite future-loader warning, not a test error;
it was not suppressed or treated as a failing assertion.

Retained earlier checks: combined accepted suggestions 6/88; focused final Home/
contract/mock/route follow-up 6/151 in 9.75s; restored pre-Home regression set 30/491
in 55.13s; committed item-10 tree 30/491 in 56.07s before the accepted title refresh.
The first broader selected run failed 1/485: ordinary mock detail omitted
the default-null viewer side present after summary parsing. The response producer
was corrected; the retained equality assertion was not weakened. An added HTTP
witness initially expected PATCH rather than the actual dedicated PUT and was
corrected. A typed zero-argument fetch spy was corrected to declare its URL argument.
Earlier database witness/export/order errors and the populated upgrade parameter
error are retained in the groundwork history; they are not successful samples.

**No full release suite ran.** The independent designated reviewer/merger owns
the single milestone release gate after acceptance/assembly; none of these author
checks is represented as that gate.

## Merge-gate correction — 2026-09-13

Main dispatch `0eeab60` requested a Medium diagnosis of two reproduced failures
without reopening Third's accepted projection boundaries. The initial focused
parity/profile run reproduced both: 2 failed / 63 passed, 14.80s.

The suspended-opponent parity fixture used `state.now = 2026-09-11T18:00Z`,
but left the server's Date at the September 13 wall clock. The mock therefore
tested pre-kickoff refusal while the server tested intentional post-kickoff
unconfirmed home history. Pinning Date to the fixture's NOW preserves the
original closed-door assertion, rather than removing it or changing runtime
access. Existing mock/database settings tests separately retain redacted
unconfirmed home history and accepted-but-unavailable opponent refusal controls.

Claude OG independently corrected the profile expectation on feature `40bbfac`:
the expected fixture is parsed with `myProfileSchema`, preserving exact equality
while accounting for additive default fields. That commit was merged here at
`70b1672`; no duplicate correction was authored.

Restored focused validation: parity, profile routes, mock settings and database
settings **4 files / 113 tests passed in 23.75s**. The local source-resolution
overlay was temporary and removed before publication. No production projection,
mock access logic, schema, migration, harness or runner semantics changed. No
full release suite ran. This is a correction handoff, not self-review acceptance.

Next owner: **Codex Third, Sol Medium**. Confirm only the two merge-gate failures
are closed and the previously accepted projection boundary is unchanged. The
feature merger owns subsequent integration and its release gate; production and
Build 18 remain untouched.

## Earlier author handoff (superseded by independent acceptance and correction handoff above)

Next owner: **Codex OG or another owner-designated independent reviewer, Sol High**.
Immediate action: review this whole backend/settings batch on settled feature
`3d65eea`, including old response redaction, canonical/manual ownership, private
revision/reset semantics, migration upgrade and durable away identity. This is
ready for review, not self-accepted and not a shipped UI.

Following-stage gate: independent High acceptance before feature integration and
consumer assembly. Claude OG owns its independently scoped screen corrections;
the assembly seat must wire stored toggle/Account/caches and replace the known
away-identity defect assertion with a positive no-RSVP post-answer regression.
The designated merger retains its one full release gate. Build 18 review and owner
release clearance still gate `main`, builds/deployment and every production action.
Changing this author's model cannot make review of its own changes independent.
