# Controller actions for unlocked matches (#291)

## Boundaries

All three actions use the existing `canManageMatch` authority: the legacy caller,
active squad owner/manager, accepted-away controller, or neutral organiser. This
does not grant fixture control to ordinary members, pending-away controllers, or
squad controllers while a neutral organiser holds the fixture.

| Action | Published match boundary | Does locking matter? |
| --- | --- | --- |
| Call it off | Before kickoff | No |
| Full time | From kickoff, strictly before the configured safety close, not already ended | No |
| This match didn’t happen | From kickoff, including completed/revealed matches, unless already cancelled | No |

The kickoff instant belongs to Full time/not played, not cancellation. Existing
manual Full time undo, not-played undo, cancellation idempotency, and signed
automatic safety-close jobs retain their existing behavior. Legacy matches retain
their stored duration; new open matches retain the 180-minute safety close.

## Audit and change

- Server `state.ts` already derives live/completed from the clock before checking
  readiness, even when the stored row remains filling or at risk. `full-time.ts`
  already uses that derivation, and `not-played.ts` already accepts published
  unlocked matches after kickoff. These write gates did not need widening.
- Server `qstash/service.ts` already derives status before cancellation. Its
  separate organiser draft-withdrawal exception is unchanged; it is not exposed
  as the published-match Call it off control.
- Detail now supplies additive `viewer.canCancelMatch`, gated by authority,
  publication/cancellation, actual end, and kickoff. Older payloads default false.
  Deploy the server with the client so this capability is available.
- The actual shared app/web match screen uses that capability instead of
  `isHost`. Full time and not played already use the corresponding server flags;
  neither adds a locked-status or caller-only screen gate.
- A focused screen loaded before kickoff now schedules its first refresh at
  kickoff and then enters the live cadence, including after a failed read. The
  old effect returned before creating any timer and could leave a filling card
  stale until the user navigated away and back. Blur cancels the timer and pending
  reads cannot restart it; draft/cancelled screens do not schedule lifecycle reads.
- The mock advances never-locked ordinary matches using the clock, including
  legacy durations. Cancellation rejects stale pre-match labels after kickoff;
  Full time accepts stale unlocked labels only inside the live window. Cancelled
  matches cannot pass the prior-ended idempotency shortcut.
- Existing completed legacy demo fixtures keep their intentional reveal/Recent
  presentation; new clock advancement does not overwrite those seeded results.

## Verification

- Real PostgreSQL tests exercise non-caller owner and manager cancellation before
  kickoff; unlocked 90/180-minute matches at kickoff; member denials; manual end
  from stale filling/at-risk rows; not played at kickoff and after completion;
  cancellation denial after kickoff; Full time denial exactly at safety close.
- Mock tests cover owner/manager/member authority, stale labels without a preceding
  read, both durations, automatic close idempotency, and cancelled-match denial.
- Composed phone and wide app-screen tests prove cancellation for a non-host
  controller, Full time/not played with a stale filling label, and hiding controls
  without the matching server capability.
- No production writes, merge, publish, or device/simulator run. Test logs and the
  local iOS export are under `outputs/controller-actions-validation/` (untracked).
