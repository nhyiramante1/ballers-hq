Status: submitted

# Off-app opponent — design and implementation evidence

Owner dispatch: initially origin/main 1f90e3f, then ACTIVE ASSIGNMENTS at e8ca767;
source base feature/squad-vs-squad f48d124.
Author: Codex New. Implementation started under the prior owner-confirmed Sol High
dispatch; the new active-assignment protocol required Sol Medium for the claim, final
validation and submission. Server/data/permission behavior still warrants its designated
independent High review. The first remote commit is the required `start:` claim; the
implementation was built before that protocol arrived and the unpushed local commit
was safely reconstructed with a named backup ref before publication.

## Release-1 boundary

Reachability: mobile New match → Who are you playing → Squad not on the app →
Opponent name → Create → match page and match cards show home versus the typed name.
The typed side has text only, no invented crest, account, membership or away identity.
It is not discoverable, invited, accepted, or subsequently linked to a real squad.
No edit/link endpoint is introduced. Existing team mode, home threshold, RSVP, guests,
lineup, check-in, teammate ratings and player reliability remain ordinary-match behavior.
No away threshold, away lineup, away permissions or cross-squad rating is invented.

Names: trimmed Unicode text, 2–60 UTF-16 code units in the contract; control/format
characters refused. The server's existing acceptableName gate refuses profanity/slurs
including its canonical variants before any match write. The mock validates shape but,
like existing mock squad names, does not claim to reproduce server profanity moderation.
Names are labels, not verified squad claims. Database storage adds exactly one nullable
text column and checks a trimmed 2–60-character label cannot coexist with an away ID.
Older rows remain null. No production migration ran.

Creation uses a dedicated /api/matches/off-app route through the existing createMatch API
method; older servers fail closed rather than silently dropping a requested opponent.
Build 18 does not call this path. Its compatibility baseline is not regenerated.
Unknown response fields remain backward compatible.

CV-187 squad-result reporting continues to require an accepted real away squad. This
scope introduces neither off-app score reporting nor records/strength evidence. Off-app
matches cannot enter that result pipeline; future records/strength must require a real
away identity and must never infer one from a display label. Player ratings/reliability
remain global player evidence, distinct from squad records/team strength.

The first local SQL/journal attempt preceded the new no-hand-edited-migrations rule.
Before submission it was removed and replaced with offline `drizzle-kit generate`
from the schema: `0023_exotic_king_cobra.sql`, its generated snapshot and journal.
The tool chose its provisional local slot/tag; this author did not select or hand-edit
a final migration number. The merge seat owns final numbering and offline regeneration
in actual merge order. The generated SQL has exactly two statements (nullable column,
label/away-ID CHECK), with no destructive backfill. Generator loaded zero web-env
values; no database connection was made. No production connection, schema push,
deploy, build or main push.

## Validation

Node 24.16.0, Vitest 4.1.10; Windows. Root dependency junction reuses the previously
owner-approved concurrency-review install; no new install. Exact shared/db export aliases
point Vitest at this checkout, not the donor worktree. Every lane and worker setting is
inherited unchanged. Temporary TypeScript paths provide the same local-source boundary.
The generated Next route types were produced with typegen, not a build.

Focused first checkpoint: 5 files / 113 tests passed, 17.28 s. Expanded route/storage
checkpoint: 3 files / 43 passed, 16.58 s; collection parity 240 files. Expanded seven-file
checkpoint initially had 142 passing / 1 failing test, 27.82 s: the author incorrectly
expected not_found from the existing no-accepted-away result guard. That guard returns
validation_failed; only the assertion was corrected. Restored individual witness passed
(1 selected / 29 unselected), 8.88 s. This is not a full-suite result.

Author mutation probes, individually applied and restored:

| Probe | Observed red |
|---|---|
| Persist opponentName as null | Create/read identity witness: 1 failure, 13.71 s |
| Remove new migration CHECK | Mutual exclusion and raw length/blank partitions: 4 failures, 10.14 s |
| Bypass acceptableName only for this field | Canonical separated profanity admitted: 1 failure, 13.80 s |

Full pnpm typecheck passed on all four packages. For that invocation, original tsconfig
files received temporary exact checkout-local paths and were restored afterward. The
pnpm_config_verify_deps_before_run=warn environment setting prevents pnpm 11's automatic
install; its workspace-reuse warning is disclosed rather than changing dependencies.
Vitest uses vitest.review-local.config.ts with equivalent temporary source aliases.
No source/lane/worker setting is changed by those environment overlays, which are not
published. Scoped source-local db/shared/web/mobile typechecks also passed.

Both-chair boundary: real service home host and teammate see the label, host retains its
ordinary activity, unrelated opponent actor gets not_found, and neither gets report/away
authority. Render checks cover home and other-chair marks: the typed side has no crest
or viewer marker. There is no actual away chair/account to impersonate in this mode.
Existing two-real-squad chair coverage remains in the unchanged feature suites. No
on-device look is claimed; the owner's screen look remains external.

The original `pnpm test:release --config vitest.review-local.config.ts` passed
**240 files / 2650 tests in 374.03 s** with the pre-protocol local SQL. After replacing
that SQL/journal with generated offline artifacts, the required final gate was rerun:
`pnpm typecheck` passed all four packages and
`pnpm test:release --config vitest.review-local.config.ts` passed
**240 files / 2650 tests in 225.19 s**, including collection parity and the real
PostgreSQL concurrency lane. No unhandled-error or failed-test section was reported.
These elapsed times are not benchmarking samples and should not be compared as
optimization evidence. The Vitest overlay only replaces package export resolution with
this checkout's source; all project/lane/worker settings remain inherited.
The local generated migration was exercised by disposable PGlite instances only.

The seven targeted files contributed **143 green tests** to the final release run;
there was no separate seven-file rerun after the generated migration. The full gate's
240/2650 result supersedes the earlier 142/143 focused checkpoint.
No on-device check, Build 18 change, production migration or deployment is claimed.

Next owner: Codex OG or Codex Third, whichever Claude OG assigns — Sol Medium
under the active protocol, one independent server/data/permission review. Reviewer
fixes P2/P3 in its own review commits; only P1 or design disagreement returns.
Following-stage gate: the separately designated High risk-boundary pass, independent
acceptance, merge-seat migration regeneration and assembled-feature gate; owner
production clearance before release.
