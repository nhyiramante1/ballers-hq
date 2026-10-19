# Fair arrivals — board #275

The match RSVP section on mobile and signed-in web includes **Coming late**. Players enter a
24-hour arrival time in the squad timezone at least 30 minutes before kickoff. The pending
arrangement appears separately as **+N coming later** and remains on the bench until arrival.
**Arriving on time instead** clears it before the cutoff. The server validates every change.

A first commitment made at or after kickoff is a walk-in. Its arrival is recorded as present,
labelled **Joined on the day**, and excluded from punctuality credit. A controller can add an
active squad member or guest until the scheduled or actual ratings reveal, whichever happens
first. Additions after the actual end (or scheduled end when no early-end event exists) are
labelled **Added after full time** and have no lateness classification.

Hosts and squad owners/managers can vouch for their controlled side. A checked-in player can
vouch for a teammate. Self-vouching stays forbidden. Vouches retain visible author and time.

## Provider contract for #277 / #272

- `match_players.first_committed_at`: earliest durable confirmed pledge. Never replaced by a
  later RSVP, Out/rejoin, controller arrival, or retry. Includes initial conditional pledges.
- `commitment_tracked`: private persistence marker distinguishing new Out rows from untracked
  legacy rows. Not exposed in the API.
- `MatchPlayer.commitment`: `before_kickoff`, `walk_in`, or `unknown`, derived against kickoff.
- `arrangedArrivalAt`: ISO timestamp of declared ETA, nullable. Changes close at kickoff −30m.
- `checkedInAt`: authoritative actual arrival, including controller adds and vouches.
- `addedAfterFullTimeAt`: nullable timestamp; `arrivalExcused` is true for this case.
- `counts.comingLater`: verified In arrangements without an arrival; excluded from lock counts.
- `attendanceVouchedBy.at`: ISO timestamp of the active vouch, alongside author identity.

Approved later #272 policy wins over the original #275 wording: arranged lateness starts from
**ETA +10 minutes**, followed by the existing first-minute grace. This branch supplies and
classifies arrival data; the day-rating deduction is the separate #277 consumer task.

## Migration and rollout

Apply `0040_fair_arrivals.sql` through the normal migration runner before activating server code.
It adds nullable timestamps plus a default-false tracking marker, then backfills first commitment
only from immutable `rsvp.in` / `rsvp.conditional` events. It never guesses from mutable `rsvp_at`.
Unreconstructable legacy commitments remain unknown. Accountless guest rows retain their data
when attached, and merged rows retain the earliest known pledge.

Local database tests use disposable migrated PostgreSQL/PGlite. UI evidence uses actual
AuthedMatchView and Expo MatchScreen with fictional API fixtures. Temporary preview overrides
are removed before release validation. No production database, main branch, deployment or EAS
publication is changed by this work.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review the feature branch
and migration. Blocker/approval: owner confirmation is required for main publication, live
migration/deployment and any EAS update; #277 consumes this contract after review.
