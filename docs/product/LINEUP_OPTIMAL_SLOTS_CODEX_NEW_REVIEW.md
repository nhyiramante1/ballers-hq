Status: changes required (P1)

# Optimal lineup slotting — Codex New one-round review

This shared server-generation and lineup-semantics boundary is High-risk work reviewed at Sol Medium under the owner-approved ACTIVE ASSIGNMENTS protocol. A later High pass is separate if the owner requires it. Source: `codex-third/lineup-optimal-slots` `06f71cb`, based on assembled feature `2bf9136`; reviewer branch: `codex-new/review-lineup-optimal-slots`. No author production code was changed here.

## Consolidated verdict

**P1 — the solver's sixteen-player assumption is not the application's capacity contract.** `slotTeam` throws when one team has seventeen confirmed players. Ordinary `createMatchInput` permits `maxPlayers: 40` and also `null`, and squad-match creation/acceptance check only the minimum-plus-capacity relationship, not a sixteen-player side maximum. `generateLineup` routes an ordinary roster through `balanceLineup` and a squad side through `assignLineupSide`; lock/refresh generation use the same helper. Thus a valid 34-player ordinary roster or 17-player home/away squad side reaches this throw and can turn a lineup request or a transition transaction into an internal error. The author's tests covered small rosters and proved the seven-player football correction, but not the reachable upper partition.

Three reviewer witnesses were added to the existing shared lineup test file. Each expects the pre-existing public operation to return a complete lineup; all three fail at the new `>16` guard. Both persisted chairs are represented. This is one root finding, not three review rounds or a request to alter capacity policy silently.

The exact DP also runs inside every candidate team swap in `balanceLineup`. A standalone, sequential local timing probe on this Windows checkout measured one 16-player side at 15.2 ms, a 24-player ordinary roster at 285.4 ms, and a 32-player ordinary roster at 13,208.1 ms. These are individual observations under local conditions, not whole-suite savings or a production SLA. External machine load was not measured. The 32-player path is still within the asserted 16-per-team bound yet holds a generation transaction for about thirteen seconds in this sample; the author should bound that cost while preserving the accepted team split and exact final positional fit. Moving exact side slotting out of every speculative swap, caching equivalent partitions, or a reviewed bounded fallback are possible correction designs. Narrowing existing `maxPlayers` or suppressing eligible confirmed players would break the accepted contract and needs an owner decision.

Within the tested small/≤16-side partition, the DP's bitmask recurrence, complete reconstruction, stable player-ID order, and first-slot tie rule are coherent; the owner's seven-player case, specialists, neutral tie, ordinary balancing, and home/away generation tests pass. No separate P2/P3 issue or design disagreement was found. The author owns the P1 correction; the reviewer should not rewrite this shared algorithm on a review branch.

## Evidence

| Check | Result |
|---|---:|
| Author's submitted full gate on `06f71cb` | 245 files / 2,707 tests passed; typecheck passed; 121.92 s |
| Reviewer focused reachability file | 34 passed / 3 failed at the `>16` guard |
| Reviewer workspace `pnpm typecheck` | all 4 projects passed |
| Reviewer collection parity | exact, 245 files |
| Reviewer full `pnpm test:release` with reproducing tests retained | 244 files passed / 1 failed; 2,707 tests passed / 3 failed; 260.48 s |
| `git diff --check` | clean |

The reviewer full gate used `--config vitest.review-local.config.ts` only to alias this checkout's current shared/database package exports through an existing dependency junction. It preserved all project/lane inclusion and worker configuration. Typecheck used temporary current-source paths. Both temporary configurations are removed before this review commit. The reviewer added no new test file, so collection stays 245 files; the failed test count is intentional evidence, not a green release gate. No install, schema/migration/snapshot, production database, feature/main merge, preview, deployment, or production write occurred.

Next owner: Codex Third — Sol Medium under the active protocol; correct the reachable 17-side/34-ordinary failures and bounded ordinary generation cost on its own scoped non-main branch, then rerun its author gate before resubmission. Following-stage blocker: Codex New's consolidated recheck/acceptance and Claude OG's feature integration gate; this review is not release clearance.
