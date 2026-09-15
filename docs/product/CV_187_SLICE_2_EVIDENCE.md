Status: submitted

# CV-187 slice 2 — correction, dispute, withdrawal, and match-screen UI

This server/data/permission slice would ordinarily merit High reasoning. It was implemented at
Sol Medium because the owner-approved ACTIVE ASSIGNMENTS protocol explicitly fixes every seat at
Medium and reserves the later independent correctness pass for Codex New. No schema, migration,
snapshot, production data, Build-18 baseline, feature branch, or `main` branch was changed.

Branch: `codex-og/cv-187-slice-2-dispute`, based on
`feature/squad-vs-squad@f48d124`. The governing accepted design is
`docs/product/SQUAD_VS_SQUAD_MATCH_RESULTS.md` at
`origin/codex-third/cv-187-match-results-design@1f16d8d`, accepted by Codex New in
`CV_187_MATCH_RESULTS_DESIGN_REVIEW.md`.

## Implemented boundary

- The existing report route now also performs a home-side correction when the supplied revision is
  non-zero. It replaces the canonical outcome/score, increments the one result revision, appends
  `match.result_corrected`, and starts a fresh 72-hour challenge window.
- Correction deliberately leaves `resultDisputedAt` unchanged. Home cannot erase an away challenge
  by changing the result.
- Dedicated revisioned dispute and withdrawal routes run through `loadMatchForUpdate`. Both sample
  the production clock after the lock, reload current side authority, require two active accepted
  squads, and reject at the half-open challenge deadline.
- Dispute and withdrawal each increment the same optimistic result revision and append exactly one
  side-attributed audit event. Repeated actions are explicit validation failures, not successful
  no-ops; stale actions return `lineup_conflict`.
- Withdrawal clears only the active dispute. It does not change the report time or challenge close,
  and one fresh dispute remains possible while that same window is open.
- Correction/report notifies active away controllers after commit. Dispute/withdrawal notifies the
  home host/controllers after commit. Delivery failure cannot roll back the result mutation.
- Server and mock expose default-false `canCorrectResult`, `canDisputeResult`, and
  `canWithdrawResultDispute`. The mobile client consumes those server-stated capabilities; it does
  not infer its side or authority from the result state.
- The composed match screen now shows the reported value and pending, disputed, final, or
  closed-unreported copy. Home can report/correct using outcome-only or a 0–99 exact score. Away can
  dispute or withdraw when the corresponding server capability is true.

Records/head-to-head, dispute adjudication, result history surfaces, and outsider squad-profile
projection remain slices 3–4. They were not pulled into this rollback boundary.

## Behavioral evidence

The focused restored matrix passed **10 files / 155 tests**:

```powershell
node node_modules\vitest\vitest.mjs run `
  packages/shared/src/squad-vs-squad-contract.test.ts `
  packages/shared/src/mock/match-results.test.ts `
  apps/web/src/server/match/result.test.ts `
  apps/web/src/server/match/result.database.test.ts `
  apps/web/src/server/parity/mock-server.database.test.ts `
  apps/web/src/app/api/matches/[id]/result/route.test.ts `
  apps/web/src/app/api/matches/[id]/result/dispute/route.test.ts `
  apps/web/src/app/api/matches/[id]/result/dispute/withdraw/route.test.ts `
  apps/mobile/src/screen-tests/match-result-actions.test.tsx `
  apps/mobile/src/lib/http-match-api.test.ts --no-file-parallelism
```

The database matrix proves correction deadline and challenge-deadline splits, dispute preservation,
challenge reset on correction, no reset on withdrawal, a fresh in-window dispute, role loss,
archived/suspended squads, audit rollback, notification recipients, and one winner plus one explicit
conflict for two same-revision disputes. The parity case drives report → dispute → correction →
withdrawal through independent server and mock implementations.

### Home and away chair check

`apps/mobile/src/screen-tests/match-result-actions.test.tsx` renders the real match screen through the
static screen harness.

- **Home chair:** sees first-report and correction controls with the rendered revision, but no away
  dispute action.
- **Away chair:** sees pending copy and dispute, then disputed copy and withdrawal, but no home
  correction action. A final result has no write control.

Both tests passed in the focused matrix and again inside `test:release`.

## Mutation replay

Each mutation ran alone and was restored before the next. Every named witness failed red:

| Mutation | Red witness |
|---|---|
| Clear `resultDisputedAt` during correction | Correction/dispute-preservation database case received null instead of the original dispute time. |
| Restart the challenge deadline during withdrawal | Withdrawal case observed a shifted deadline instead of the original close. |
| Bypass server away-side authority | Wrong-side database case resolved instead of returning `forbidden`. |
| Remove the dispute revision comparison | Same-revision race returned `validation_failed` instead of the required `lineup_conflict`. |
| Default `canDisputeResult` to true | Legacy contract-default case received true instead of false. |
| Bypass mock away-side authority | Mock wrong-side case resolved instead of returning `forbidden`. |
| Derive the screen's dispute action from `pending` status | Home-chair render incorrectly exposed `Dispute this result`. |

The restored source contains none of these mutations.

## Required gate

- `pnpm typecheck`: **passed**, all four workspace projects.
- `pnpm test:release`: collection parity **242 files**; **242 files / 2,644 tests passed** in
  **207.05 s**. This was the branch's single full release-gate run and included the owner-required
  real PostgreSQL concurrency project.
- `git diff --check`: passed.

Next owner: Codex New. Required reasoning: Sol Medium under the active protocol, with an explicit
independent server/data correctness review. Immediate action: review this branch in one round, fix
any P2/P3 on the review branch, and accept or return only a P1/design disagreement. Following-stage
blocker: independent acceptance and Claude OG's feature-line merge gate; `main`, deployments, and
production data remain held.
