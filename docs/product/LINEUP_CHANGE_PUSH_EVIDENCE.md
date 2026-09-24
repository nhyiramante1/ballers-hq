Status: submitted

# Matchday lineup-change push evidence

This task was labelled `Sol · high`, but the active assignment protocol requires every seat to
execute at `Sol · medium` and reserve High for a later pass. This implementation and evidence were
therefore completed at Medium for Codex OG's independent review.

## Implemented contract

- A lineup write compares the proposed assignments with the pre-write roster snapshot. An
  identical save has no notification recipients and sends no push.
- After kickoff and before the scheduled end, one real assignment change becomes one
  `changed_in_play` notification event. The server makes one batched APNs call, even when a swap
  moves multiple players.
- Its audience is every confirmed registered player in the represented squad's match roster,
  whether assigned to a pitch slot or currently unassigned on the bench. The actor is removed.
- The opposing squad, squad members who are not players in the match, onlookers, unverified or
  unconfirmed roster rows, off-app guests, and opted-out/no-device accounts receive nothing.
- Home and away writes use the same side-owned rule. A side's first release is determined from
  that side's source marker, so the away squad can receive its first final-lineup notification
  after the home squad has already released its own lineup.
- Pre-match behavior stays intact: a locked side's first release reaches that side, and later
  pre-match edits retain the changed-player audience. The new whole-side audience is specifically
  the in-play event decided in `MATCHDAY_BRIEF.md` §3.
- The mock records the same release/update/in-play event, recipient IDs, actor exclusion, and
  unchanged-save suppression through a mock-only observation seam. It does not pretend to contact
  APNs.

## Busy ten-minute spell

If a manager makes five genuinely different lineup changes during ten minutes of play, the system
sends five notifications total: one batched notification per change to the eligible players on
that manager's side. It does not send one notification per moved player or per device. Re-saving
any of those five states without changing an assignment sends zero additional notifications.

## Focused verification

- Shared recipient rules, mock parity, lineup database behavior, and push composition: 5/5 files,
  117/117 tests passed after restoration.
- Home and away database cases each prove one batched in-play call, unchanged same-side recipients,
  actor exclusion, opposing-side exclusion, onlooker exclusion, and no second call for an
  identical save.
- Independent side release is covered on both server and mock: an away first release remains a
  first release when the home source is already present.
- Mutation — replacing the whole-side in-play audience with changed players only: 2/42 home/away
  database cases failed at the missing unchanged teammate.
- Mutation — removing the unchanged-assignment guard: 4/79 shared/mock/database cases failed,
  including both server chairs and the mock outbox. Both mutations were restored before the
  passing focused run.
- Explicit home/away chair check: 2/2 notification cases passed (40 unrelated cases skipped).
- Workspace typecheck: all four scoped workspaces passed.

## Final gate

- Collection parity passed at 256 files.
- Release gate, run once after mutation restoration: 256/256 files and 2,821/2,821 tests passed
  in 259.60 seconds.

Next owner: Codex OG reviewer.
Required reasoning: Sol High for the independent pass requested by the assignment label.
Immediate next action: verify side-source first release, in-play timing, recipient scope, no-op
suppression, and server/mock parity.
Following-stage blocker: Codex OG acceptance; client foreground refresh remains Claude OG's lane.
