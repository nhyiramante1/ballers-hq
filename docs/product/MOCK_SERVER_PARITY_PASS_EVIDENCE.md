Status: submitted

# Mock/server behaviour parity pass

## Scope and outcome

The parity probe now exercises ordinary, typed off-app-opponent, and two-real-squad matches through
the actions exposed by those modes. It compares observable outcomes, refusal codes, persisted
projections, and chair-specific capabilities between `createMockApi` and the relational services.

The pass found and corrected one P2 product drift: ordinary and off-app `createMatch` returned the
mock's raw stored object, while the server returned the normal read projection. New matches in mock
mode therefore omitted lineup preference and viewer capability fields until the next write or
reload. `createMatch` now passes through the same `updated` projection boundary used by subsequent
mock writes. Creation parity covers all three modes; IDs, slugs, and timestamps are deliberately
ignored, and `expectedTurnout` is excluded because the in-memory fixture includes player history
that `seedServer` does not model as historical match rows.

The relational parity fixture now also persists lineup-view preference, cross-squad rating consent,
typed opponent name, and squad-match settings instead of silently exercising legacy defaults.

## Action matrix

| Action surface | Ordinary | Off-app opponent | Two real squads | Evidence |
| --- | --- | --- | --- | --- |
| Create and initial read projection | pass | pass | pass | three-mode creation projection |
| RSVP and withdrawal | pass | pass (same ordinary contract) | pass, including ambiguous/selected side | existing Slice 3 RSVP witnesses |
| Host-add / remove off-app player | pass | pass | pass for selected home side | common host-action and controller-add witnesses |
| Public guest tap / approve / reject | pass | pass | pass from both controlled sides | ingress and dual-controller witnesses |
| Role claim / release | pass | pass | shared match role contract | common host-action witness plus release gate suites |
| Check-in | pass | pass | pass after guest approval; pending guest refused | claimed-guest/check-in witness |
| Generate / save shared lineup | pass | pass | pass for legacy shared mode | exact generated-lineup and stale/cross-side witnesses |
| Generate / save one side | n/a | n/a | excluded here: owned by the reassigned null-source P1 | Codex OG `null-source-refresh` |
| Account and per-match lineup view | legacy view only | legacy view only | pass | preference revision/projection witness |
| Invitation accept / decline | n/a | n/a | pass, including thresholds, sharing, closed and suspended states | success and refusal witnesses |
| Convert declined challenge | n/a | n/a | pass | surviving-home normalization witness |
| Cancel | pass | pass | pass from home and away chairs | common host-action and accepted-squad chair witnesses |
| Host transfer/drop | pass | pass | pass across role, side, phase, rollback, and clock boundaries | Slice 3 transfer matrix |
| Attendance vouch | pass | pass | pass | three-mode vouch projection witness |
| Peer rating and consent enforcement | pass | pass | pass for teammate; opponent refused | rating read-after-write and side witness |
| Result report/correct/dispute/withdraw | n/a for squad record workflow | n/a for squad record workflow | pass | CV-187 slice 1/2 parity witnesses |

Search/suggestion reads, crest coherence, blocks, profile search, rating reveal, and error precedence
remain in the same probe file from CV-192 and continue to pass. HTTP parsing/authentication,
notification delivery, and transaction/deadlock behaviour are intentionally verified by their own
route, notification, and concurrency suites rather than simulated as MatchApi projection parity.

## Reassigned P1 boundary

The board explicitly moved the null-source automatic-lineup defect to Codex OG and directed this
branch not to start it. A focused side-generation witness reproduced that same defect: generating
one side on this older base caused the server to populate the untouched side while the mock left it
empty. The witness was removed rather than duplicating or conflicting with the dedicated fix.
One-side generation becomes part of this matrix when the accepted OG correction is assembled.

## Verification

- Final focused parity file: 74/74 passed.
- Successful invitation witnesses: 2/2 passed.
- Ordinary/off-app role, add/remove, and cancel witnesses: 2/2 passed.
- Account/per-match lineup preference witness: 1/1 passed.
- Accepted squad cancellation from home and away chairs: 2/2 passed.
- Attendance vouch across ordinary, off-app, and squad modes: 3/3 passed.
- All four workspace typechecks passed.
- Final release gate: exact collection parity at 245 files; 245 files / 2,719 tests passed in
  237.10 seconds on this machine.
- Home/away chair evidence: the explicit accepted-squad cancellation pair and the existing
  dual-controller guest-decision cases passed inside the focused file and final release gate.

The pre-fix creation implementation was also the mutation witness: returning the raw match instead
of `updated(match)` made ordinary and off-app creation fail on the absent projected lineup/viewer
fields. Restoring the projection boundary returned the complete 74-case parity file to green.

## Constraints

No schema or migration was changed. No main or feature branch was merged. No preview, deployment,
production write, or release action was performed.

Next owner: Codex reviewer / Claude OG merge seat.
Required reasoning: Sol High for the server/data review.
Immediate next action: review this parity checkpoint, then assemble it with the accepted
null-source correction so the excluded one-side row can become green.
Following-stage blocker: one-side lineup parity remains owned by the separate Codex OG P1 branch;
publication to main remains subject to the release program's existing owner gate.
