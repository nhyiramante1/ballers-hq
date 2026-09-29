Status: submitted

# Account deletion closes incoming squad invitations

## Decision

- Account deletion changes every pending squad invitation addressed to the deleted user to the
  existing terminal `declined` state and stamps `respondedAt` with the deletion time.
- The update runs inside the account-deletion transaction. No schema or migration change is
  needed.
- Invitations sent by the deleted user remain pending. The squad sent the invitation, the sender's
  retained history row becomes `Former player`, and a surviving squad can still honour the request.
- Invitation creation locks the invitee's live identity. This serialises it with deletion so an
  invitation cannot be inserted after deletion has passed its cleanup statement.
- The shared mock mirrors the incoming-invitation terminal transition.

## Chair witnesses

- Invitee chair: after deletion, `listMyInvitations` is empty and the retained database row is
  `declined` with the deletion timestamp.
- Squad chair: `listSquadPendingInvitations` is empty for the same invitation. Its existing live-
  account join remains a defensive read boundary as well as the transactional state change.
- Sender lifecycle: when the deleted account sent an invitation, the row remains `pending`; the
  invitee can still read it, attributed to `Former player`, after squad ownership passes to a
  surviving manager.

## Existing lifecycle audit

- Deletion: covered here for incoming and outgoing invitations.
- Squad archive and suspension: existing invitation reads and acceptance already refuse inactive
  squads; unchanged.
- Invitation decline and acceptance: continue to use their existing terminal states and locked
  response transaction; unchanged.
- Leaving a squad and owner succession: outgoing invitations remain squad-owned and valid; the
  sender-deletion witness exercises owner succession.
- Match cancellation and organiser step-down do not own squad invitations and require no change.

## Mutation evidence

Temporarily changing both cleanup predicates from `pending` to `accepted` produced exactly the two
intended failures:

- database witness: stored row remained `pending` with no response timestamp;
- mock witness: the deleted account still saw its pending invitation.

The predicates were restored and the focused suite passed 3 files / 87 tests.

## Gate

- All four workspace typechecks passed (shared, database, web, mobile).
- Test collection parity: 327 files.
- Single release run: 327 files / 3,357 tests passed in 160.98 seconds.
- No screens changed, so screenshots are not applicable.

## Review handoff

Reviewer: Claude OG. This is the queued small follow-up on
`codex-third/squad-venues-server`, intentionally sharing the already submitted Squad Pitches server
branch for one eventual production merge.
