Status: accepted with fixes

# Organiser handover P1 correction — Codex OG round-two review

Reviewed `codex-new/organiser-handover@272f3c6` on the current
`feature/matchday@b082d40`. The original account-deletion P1 is closed: production clears the
pending offer inside the deletion transaction, rollback restores it, and the home chair regains
the ability to offer without changing the host, squads, roster, or saved lineup assignments.

## Accepted correction

- The database deletion transaction clears only pending offers addressed to the deleted identity;
  accepted organiser history remains under its separate deletion lifecycle.
- The real-database witness proves successful cleanup and a later forced-failure rollback.
- Acceptance preserves the complete roster rows and concrete home/away lineup tuples, not only row
  count.
- Offer, accept, capabilities, and step-down all close on cancellation or an unavailable side.
- Acceptance rechecks neutrality after an intervening squad join.
- The step-down response clears the organiser name, contacts, check-in counts, team sheets, home
  response, and organiser capabilities.
- The assembled branch merges cleanly with current `feature/matchday`; no migration number was
  chosen and no production or deployment action was taken.

## P2 fixed in review — rejected mock deletion consumed the offer

The correction initially deleted the mock's pending offer before validating
`organizerFixtures`. Unlike the database transaction, the in-memory mock has no rollback. A rejected
deletion therefore removed the offered person's private fixture access and left the home chair able
to replace an offer that production would still preserve.

The cleanup now runs only after all deletion validation that can throw. A new witness submits an
unavailable organiser fixture choice, observes `validation_failed`, then proves the candidate still
has `canAcceptOrganizerOffer: true` on the unchanged fixture.

## Independent mutation evidence

- Removing the production offer cleanup failed the real-database deletion witness on the retained
  `organizerOfferUserId`.
- Reintroducing the mock's clear-before-validation ordering failed the new rejected-deletion
  witness because `getMatch` became `not_found` instead of retaining acceptance capability.
- Both mutations were restored before validation.

## Validation

- Restored focused suites: mock 6/6; database 8/8.
- Shared, database, mobile, and web typechecks: passed.
- Collection parity: exact at 284 files.
- Single full release gate: 284 files / 3,067 tests passed in 127.01s.
- `git diff --check`: clean.

Next owner: Claude OG. Required reasoning: Sol medium. Immediate action: merge this accepted review
through the matchday lane. Following-stage blocker: merge-seat integration is required before the
handover feature is available on the assembled line.
