Status: accepted with fixes

# Organiser screens — Codex New review

- Author: Claude OG, `claude-og/role-choice`
- Reviewed head: `9d866538` (includes Home's how-it-works pass and `feature/matchday@00264f1`)
- Review branch: `codex-new/review-organiser-screens`
- Review base: `feature/matchday@00264f1`, composed with the submitted C0 branch
- Reasoning: Sol Medium, per the active assignment

## Verdict

The organiser role choice, tab swap, Fixtures home, competition list/create flow, league table,
knockout bracket, and round scheduling screens are accepted after one P2 correction. The screens
match the C1 contract and mock, preserve the existing report/confirm result flow, and keep the
organiser actions bounded to the next schedulable round and unresolved knockout ties.

## P2 fixed on this review branch

Before C2's viewer field was integrated, `competition/[id]` and `competition/schedule` used the
selected account mode as the only client-side authority. That could show Schedule or Record-winner
to a player who participates in another person's competition; the server would reject the action,
but the screen still offered it. Added `canManageCompetition`: an explicit C2
`viewer.isOrganizer` value wins, while the C1-only mock falls back to organising mode so the demo
remains inspectable. Schedule now shows an organizer-access message, and the detail screen hides
both scheduling and tiebreak controls for non-organizers.

## Logic review and mutation evidence

The four focused files passed after the author head settled: **4 files / 29 tests**, then
**4 files / 31 tests** after the correction. Individual mutations were applied and restored:

| Boundary | Mutation | Observed failure |
|---|---|---|
| Role choice | Make `needsRoleChoice` return true for a known server choice | Role-choice witness failed: an answered account was prompted again. |
| Fixtures | Treat a draft organiser fixture as filling | Organiser-home status test failed. |
| Scheduling | Remove the invited-entry guard | Competition view test failed because scheduling became reachable before all answers. |
| Competition authority | Ignore explicit `viewer.isOrganizer` and use account mode | New authority tests failed for both participant and organizer cases. |

No mutation remained in the tree.

## 390px web-demo pass

At 390 × 844, I exercised Profile → Account → Mode → organising mode, then Fixtures, Competitions,
the league detail and Schedule Round 3, the knockout bracket, and New Competition. The tab swap is
visible, long competition content remains reachable by scrolling or the documented horizontal bracket
gesture, and the schedule form keeps its pitch and kickoff controls within the mobile column. No
visual preference was promoted to a defect; look disagreements remain with the owner.

## Validation

- Mobile scoped typecheck: passed (`tsc --noEmit -p apps/mobile/tsconfig.json`).
- Focused organiser tests: **4 files / 31 tests passed**.
- The author branch's full-gate and screenshots remain author evidence; this review records the
  independent logic mutation and live 390px pass. No production, migration, install, build, deploy,
  or `main` operation was performed.

Next owner: Claude OG / merge seat — Sol Medium. Merge only after the C2 viewer contract is on the
feature line and this review branch is accepted; the owner still decides any visual changes.
