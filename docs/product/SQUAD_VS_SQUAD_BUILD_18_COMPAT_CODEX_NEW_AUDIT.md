Status: blocked — Will the owner defer main until Build 18 is replaced, or explicitly accept its degraded squad-match lineup and rating interactions?

# Build 18 compatibility audit — assembled squad-vs-squad feature

This is a High-risk contract/server-permission release boundary performed at Sol Medium under the current ACTIVE ASSIGNMENTS protocol. It is not an independent High review of the correction authored here. Source: shipped Build 18 `df5bce1`; comparison: current `origin/main` versus assembled `feature/squad-vs-squad` `72cbbfa`; author branch: `codex-new/svs-build-18-compat`. No version/build/capability header exists in Build 18's `http-match-api.ts`, so server-side behavior cannot safely branch by client version.

## Disposition

The wire is additive: Build 18 parses tested server and mock detail/list/public/profile responses and discards new fields. The frozen 18-root `build-18-wire.test.ts` remains untouched and passes; its old enum/check/refinement descriptors remain pinned. `TEAM_MODE` and `MATCH_STATUS` are not widened, and squad matches use the old `teamMode: "none"` value.

One concrete server regression was corrected: `PUT /api/matches/[id]/lineup` previously refused every settings-mode squad match. The old no-side, no-settings-revision whole-roster payload now resolves the actor's live represented side, validates the complete roster and persisted team partition, compares the opposing assignments and colour to canonical values, and writes/notifies only the actor's side. Opposing rows and source marker remain unchanged; altered opposing positions/colour, crossing, stale revision, and ambiguous representation refuse without a write. The mock mirrors this rule. Both home and away chairs have focused database and mock witnesses; ordinary and pre-settings paths retain the old shared writer.

Two old-client interactions cannot be made reliable within the accepted additive/no-version boundary:

1. **Hidden opponent lineup.** Build 18's editor initializes from saved assignments only when *every* confirmed player has a visible team and slot; it then requires a complete, balanced two-team assignment and always sends both colours. With opponent sharing off, a home controller receives two canonical away rows but their positions are redacted. The frozen editor sees 4 eligible / 2 positioned, starts empty, and can only rebuild guesses for the away side. A safe same-side write must refuse changed opposing positions; accepting those guesses would overwrite another controller's private lineup. Separately, a fixed-side match with sides differing by more than one player cannot pass the frozen editor's `balanced` Save guard. The new side-owned editor is unaffected.
2. **Opted-out opponent rating.** Build 18's shipped `rateableTeammates` predicate offers every other checked-in account. It strips the new optional `showAsRatingCandidateToViewer` fact. For an accepted squad match, an opted-out checked-in opponent is therefore offered on the old rating screen, while the server correctly returns `forbidden` and persists no rating. Permitting that write would violate the consent boundary; removing the opponent from all legacy responses would falsify roster/count/lineup views and cannot be targeted to Build 18 without identification.

These are reachability/meaning limitations, not schema parse failures. A dual controller with no selected roster side similarly cannot use old side-omitting generate/add/cancel bodies where side ownership is ambiguous; the accepted design deliberately refuses rather than guessing. The owner must choose the release policy. This branch must not be merged to the feature line or used as `main`/production clearance without that decision and independent review of the old-route correction.

## Contract, route, and response inventory

| Changed surface since `main` | Build 18 request/parse boundary | Witness/disposition |
|---|---|---|
| Match summary/detail: optional opponent, off-app label, invitation/settings, result, lineup view/source, viewer capabilities; player `squadId`/rating candidate | `GET /api/matches`, id/slug detail, and every old detail-returning write use `matchSummarySchema` or `matchDetailSchema` | Old runtime projection parses actual server home/away/redacted detail, list, public response, and mock accepted/pending/ordinary/off-app detail. New keys are stripped; old status/team enums and team-slot/colour refinements pass the frozen guard. |
| Profile: optional settings/view/consent fields | `GET/PATCH /api/me` old `myProfileSchema` | Mock emitted profile parses to old root; old private required fields remain pinned. Consent is private and stripped rather than leaking onto player cards. |
| Public match: optional side choices | `GET /api/public/matches/[slug]` and tap-in response use old `publicMatchSchema` | Actual server public payload and mock payload parse; old guest body without `squadId` infers home while pending, but accepted two-side ingress remains intentionally explicit. |
| Ordinary create: optional off-app `opponentName`; dedicated squad/off-app creation | Build 18 posts old create body to unchanged `/api/matches` | Old body still parses/creates ordinary match; extra label is discarded on read. New creation routes are not requested by Build 18. |
| RSVP/guest/controller add: optional `squadId` | Old `{rsvp}`, tap-in, `{name}` still parse on unchanged routes | Existing server/mock database witnesses cover persisted side, single eligible-side inference, pending-home guest, and refusal of ambiguous accepted two-side insertion; no old body is silently reassigned. |
| Cancel: optional `actingSquadId` | Build 18 posts `{}` to unchanged cancel route | Single represented home/away controller still succeeds; dual-controller omission refuses `validation_failed`, matching deliberate no-guess side ownership. Existing database tests cover both chairs. |
| Lineup generate/save; new side-owned sharing/view routes | Build 18 posts `{expectedRevision}` to generate and PUTs complete `{expectedRevision,assignments,teamColours}` without side | Existing home/away generation tests pass; this branch restores safe old whole-roster save. New side-owned routes are not requested by Build 18. Hidden-opponent editor limitation above remains. |
| Rating consent and CV-187 result/revision/dispute | Old `ratePlayer` stars body still parses; old client does not call new result routes | Same-side and opted-in writes remain valid. An opted-out opponent is offered by the old UI yet rightly refused. Result fields/capabilities are optional and stripped; result routes are new-only. |
| Other old request routes (publish, transfer, approve/reject, remove, vouch, role, check-in, squad/profile/discovery) | Existing verb, path, and required schema fields unchanged by this feature | No route deletion/retyping in the scoped route diff; frozen shared roots cover their response schemas. Existing release suite runs their service/route cases. New suggestion/preference/side routes are additive. |

The runtime projection in `build-18-runtime-schema.ts` uses the exact old field membership checked against `df5bce1` and current unchanged leaf validators; the frozen descriptor/refinement guard independently protects those old leaves. It is test-only, not a new production contract or a replacement for the frozen guard.

## Validation

| Check | Result |
|---|---:|
| Focused old-wire, runtime response, old accept/no-number, lineup/consent, mock/server chair checks | 6 files / 147 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Collection parity | exact, 246 files |
| First full `pnpm test:release` attempt | 245 files / 2,706 tests passed; 1 packages-fast file failed to collect because the temporary local alias skipped that project; 119.46 s |
| Corrected alias, affected collection check | 1 file / 3 tests passed |
| Corrected full `pnpm test:release` | 246 files / 2,709 tests passed; 131.74 s |
| `git diff --check` | clean |

The two full attempts used `--config vitest.review-local.config.ts` solely for current-source shared/database exports through an existing dependency junction. The overlay inherits the repository's project inclusion, collection, worker settings, and test environment. Typecheck used temporary source paths for the same checkout-local reason. The first failed result is retained, not counted as a successful full gate. Both temporary configurations are removed before publication. No install, production database, schema/migration/snapshot, Build 18 binary, feature/main merge, preview, deployment, or production write occurred.

Next owner: Claude OG/owner — Sol Medium under the active protocol; decide whether Build 18's known unusable/false-offer squad-match paths block `main`, and designate an independent reviewer for the old-route correction if release proceeds. Following-stage blocker: explicit owner release-policy decision and independent review before feature integration, `main`, or production publication.
