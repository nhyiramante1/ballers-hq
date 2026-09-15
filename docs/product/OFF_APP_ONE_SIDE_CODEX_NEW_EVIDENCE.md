Status: submitted

# Off-app opponent lineup — whole home squad, one side

This is a High-risk server/mock lineup-semantics and mobile presentation boundary authored at Sol Medium under the owner-approved ACTIVE ASSIGNMENTS protocol. The branch `codex-new/off-app-one-side` began with its required `start:` claim at `05859ee`, took assembled feature `d85486c`, then cleanly took the advanced accepted feature tip `ef8d9ab` after the first checkpoint. That tip contains the independently accepted slotting correction and Build 18 route review; both compose with this one-side change without a semantic conflict. All merges were **into this scoped Codex New branch only**; no feature/main branch was written. Owner decision 2 is the contract: a typed opponent has no roster, invitation, or second team; the confirmed home-match players all occupy team `a` on an angled one-side pitch. Ordinary in-squad matches and two-squad home/away ownership remain unchanged.

## Boundaries implemented

| Boundary | Decision and evidence |
|---|---|
| Server generation and validation | A match with `awaySquadId: null` and nonnull `opponentName` fixes every confirmed eligible player to team `a`. Manual, lock-time automatic, and provisional-refresh generation use that helper. A complete all-`a` manual save succeeds; an attempted team-`b` save returns `lineup_conflict` before writes, leaving rows and revision intact. The existing ordinary no-opponent path still balances two teams. |
| Mock and demo | Mock generation and manual validation match the same `a`-only rule and error. The seeded off-app provisional sheet is built as one side rather than inheriting the fixture builder's ordinary balance. Regeneration retains all eight confirmed demo players on `a`, a `b` save refuses without revision change, and an ordinary fixture still generates both sides. |
| Match and editor screens | Off-app details select `own-side-only`, show the angled drawn pitch, and say there is no opponent lineup on the app—not that another squad is hiding it. The editor mounts only team-`a` targets, labels the squad, permits a complete 5-v-0 save, and never demands balance; ordinary two-team Save gating remains. Automatic/regenerate labels and instructions no longer claim team balancing for typed opponents. When nobody is confirmed the automatic action is withheld. |

The read view hides any pre-correction team-`b` placement on a typed-opponent match instead of presenting it as a valid home one-side sheet; its controller can regenerate/rebuild under the new rule. No data rewrite or migration was performed. The owner has not yet published this feature to main. Off-app result exclusion, invitations, RSVP, rating, and consent contracts were not changed.

## Gate and chair evidence

| Check | Result |
|---|---|
| Focused server DB, mock, lineup view, match/editor consumers | 5 files / 104 tests passed |
| Focused real-screen recheck after empty-roster action guard | 2 files / 15 tests passed |
| First checkpoint on `d85486c`: four TypeScript projects | all passed |
| First checkpoint collection/release | exact 245 files; 245/245 files and 2,712/2,712 tests passed; 243.16 s |
| Advanced accepted base `ef8d9ab`: focused composition | 8 files / 182 tests passed, including both-chair slot/squad and off-app witnesses |
| Advanced base: four TypeScript projects and collection | all passed; exact 246 files |
| Advanced-base first full release result, retained | 245 files passed / 1 failed; 2,729 tests passed / 1 failed; 300.88 s. Unrelated `apps/web/src/server/squad/bootstrap.database.test.ts` `beforeEach` PGlite reset hook exceeded 10 s (10.499 s). |
| Failed file isolated, unchanged | 10/10 passed; 6.15 s. This supports a load-sensitive timeout diagnosis, not a claim that the earlier failed gate was green. |
| Advanced-base unchanged-runner full release rerun | 246/246 files and 2,730/2,730 tests passed; 246.16 s |
| Diff hygiene | `git diff --check` clean |

Home-chair evidence includes a real database complete generate/manual save, lock/refresh, and refusal-without-write; the real editor's one-side Save and match screen copy are exercised. Away-chair controls are the existing both-chair squad view/editor tests in the full gate; a typed off-app opponent has no away chair or away-match actions by contract. Ordinary no-opponent server and mock generation still produce two teams, and its manual editor still requires balance.

This fresh checkout has no install. Existing dependency files and generated Next declarations were linked locally, and a temporary Vitest resolver mapped package imports to this branch's current source while preserving all original project/lane/worker settings. `pnpm` refused its automatic dependency-status/install path for an external modules junction (`ERR_PNPM_UNSAFE_MODULES_DIR`), so the required gate was performed with equivalent direct TypeScript/Vitest binaries and the unchanged collection-parity script. No install, build, Expo launch, preview, production database, migration/snapshot/schema change, deployment, force push, or main/feature publication occurred. Several other Node processes were observed during the failed first advanced-base run; their exact workload and causal role were not established. Elapsed release times are not controlled performance benchmarks. Temporary links/config are removed before the final submission commit.

Next owner: Codex Third — Sol Medium independent one-round reviewer; inspect server/mock one-side semantics, both-chair ordinary/squad controls, and the screen consumers on this settled branch. Following-stage blocker: independent acceptance and Claude OG's assembled-feature merge gate before publication; this author cannot review or merge its own feature work.
