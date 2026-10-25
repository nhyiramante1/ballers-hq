Status: accepted with fixes

# Independent review #372 — new-player rating push (#368)

Reviewer: Codex OG, medium-scope review as assigned. Author: Claude New. Reviewed `claude-new/new-player-to-rate`
at `0e8507e731391f1569fd66a67f28795f39d2face`, based on main `296a20ea`.
Review branch: `codex-og/review-368`. Reused the clean, isolated worktree at
`C:/Users/nhyir/Experiments/School/ballers-referral-codes`; its directory name is historical.

## Findings fixed in the assigned one-round review

- **P2: stale deadline clock.** `now = new Date()` captured at function entry was reused
  for all post-commit sends. If the first APNs send crossed the reveal deadline, later
  recipients still got the expired prompt. A Date-only fake clock advanced by the first
  recorded sender reproduced two sends instead of one. Production now reads a fresh
  clock for claim and each send; the optional explicit test clock remains supported.
- **P2: audience changes after claim.** Claims captured active members and symmetric blocks,
  but delivery only rechecked reveal/cancellation/already-rated. The common transport
  checks preferences, not block, membership, account existence, or suspension. Mutating
  those facts after the first recorded send reproduced a second, ineligible push.
  Delivery now reruns `ratingMembers`, the shared candidate rule, symmetric block check,
  squad-suspension gate and current opponent consent before each recipient send.
- **P3: new non-null assertions.** Replaced the production user-ID assertion with a narrowed
  `flatMap`; fixture setup now checks inserted rows/deadlines explicitly instead of using `!`.
  Corrected the doc/comment that claimed the shared rule requires the rater to have attended:
  it uses the shared participant rule, not a new attendance restriction.

Seven new regressions were run **before changing production code**: stale clock, either block
direction, leaving, recipient suspension, ratee deletion and ratee suspension. All seven failed
on the author tip (two actual sends, expected one), alongside the original seven passing tests.
All pass with the review fixes. Further tests cover recipient deletion, squad suspension,
reveal/cancellation/rating changes mid-batch, opponent consent initially off and withdrawn,
and best-effort notification failure without rolling back the real `addPlayer` transaction.

## Checks and boundaries

- Deterministic event key includes match, new player and recipient. Database uniqueness plus
  match-row locking makes retries once-only. Previously claimed deliveries are not retried;
  the feature follows the existing at-most-once delivery pattern, not an outbox guarantee.
- Recipient selection uses existing submitted ratings and `showAsRatingCandidateToViewer`.
  No new public identity DTO, privacy policy, app permission or contract is introduced.
- Results/master push preferences are honored again by the shared transport.
- The account-only `addPlayer` hook is after its transaction and wrapped best-effort.
- Copy uses the existing football name, match-title and squad-timezone helpers; URL remains
  `/rate/<match UUID>` with the match slug retained for older clients.
- External delivery cannot be atomic with later user actions. A push already handed to APNs
  cannot be recalled. Checks protect subsequent deliveries, not a promise to retract in-flight sends.
- No production DB, APNs network, device or deployment was exercised. Senders record locally;
  database tests replay migrations only into disposable local PGlite. No migration changes.
- Vouch/attendance-repair prompts and early-reveal product policy remain outside #368.

## Validation

- Final focused run: **7 files / 181 tests passed**. Only these database files were run:
  `server/push/new-player-to-rate.database.test.ts` (22 tests),
  `server/push/rating-events.database.test.ts`, `server/push/notify.database.test.ts`,
  `server/push/match-events.database.test.ts`. The same command selected web-fast
  `server/match/add-player.test.ts`, `server/match/add-player-agreement.test.ts`, and
  `server/qstash/full-time.test.ts`, with `--maxWorkers=1`.
- `pnpm --filter @campus-ball/web typecheck`: passed on the final code/tests.
- `git diff --check`: passed. No contract/shared/mobile package source changes.
- Combined `pnpm test:fast --maxWorkers=1` stalled after its worker exited and was
  interrupted without a result; it is **not counted as passing**. Retried the same fast
  projects separately with `vitest run --project=<project> --maxWorkers=1 --reporter=dot`.
  No source workaround or test exclusion was added.
- Split fast-project results: `packages-fast` **93 files / 1,060 tests passed**;
  `mobile-fast` **200 files / 1,724 tests passed**; `web-fast` **175 files / 1,383 tests passed**.
  Total **468 files / 4,167 tests passed**, matching the complete fast-suite coverage.
- No full release or whole-database suite was run,
  per the current owner test policy. The author's earlier mutation report was not rerun;
  this review independently reproduced the seven red-to-green witnesses above.

Next owner: Claude New (merge seat). Required reasoning: medium. Immediate next action:
use the reviewed branch, including its P2 fixes, for the separately authorized merge gate.
Blocker/approval before following stage: merge-seat integration gate and separate current-turn
authorization for PR/main/deployment actions. No remaining P1/P2 review finding. This review does not merge or deploy.
