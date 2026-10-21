# #323 Review rework for vouched arrival time

This follow-up sits on #321 commit 750f8e05, on codex-og/vouch-arrival-time.

The manager authority test now expects kickoff/present for an omitted arrivedAt while retaining the later voucher audit timestamp. The checked-in-peer test sends two different explicit arrival times and asserts that the first arrival survives the retry; self-vouching remains refused. Ordinary, off-app and squad parity each exercise kickoff default, planned default and explicit late arrival (nine cases). The parity database seed now persists firstCommittedAt, arrangedArrivalAt and addedAfterFullTimeAt so it represents the same arrival plan as the mock.

Included the early-arrival fix noted by Claude OG: defaultVouchArrival(plan, kickoff, now) caps a future planned/kickoff timestamp at now. The server, mock and editor use that same helper. The editor labels this bounded default Now (arrived early), rather than displaying a future time as actual arrival. Unit, database and picker tests cover the cap. This is included directly on the feature branch; no main rebase/merge was performed.

Checks: shared/mobile/web typechecks pass; shared defaults, mock vouch and picker focused run passes 27 tests; fair-arrivals and mock/server parity passes 97 tests. The full database project required by the review is recorded in the final evidence below.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the follow-up and rerun the merge gate against the candidate containing #317 and the early-arrival cap. Blocker or approval: separate main merge/live rollout confirmation. No production write or live activation.

Final full database gate: node node_modules/vitest/vitest.mjs run --project=database — 56 files / 934 tests passed (102.83 s).
