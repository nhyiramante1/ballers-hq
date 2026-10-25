# #385 — A new rating candidate must have been seen before early reveal

Codex OG, 2026-10-24. Branch `codex-og/early-reveal-seen`, base `de514612`.

The existing everyone-submitted and attendance-closed rules remain. Early reveal
also checks each active rater's **first** submission against each currently
offered candidate's availability. A late candidate must either have a rating from
that rater or appear in a fresh server-side `rating.screen.seen` receipt for them.
Original candidates can still be skipped. The ordinary scheduled reveal does not
consult this gate and never waits for receipts.

Availability uses roster creation and accepted attendance events (including
vouches), falling back to recorded check-in time for legacy rows. A backdated
vouch is new when accepted, not at its claimed arrival. Correcting a vouched arrival
does not reset that acceptance time. First submission comes from persisted rating
creation/submission events, not the most recent edit. Current membership, account,
profile and candidate/side/consent rules continue to determine who is offered.

## Rate-screen acknowledgement

The mobile/web Expo rate screen opts into the existing match read with
`getMatch(id, undefined, { ratingScreen: true })`. HTTP adds `ratingScreen=1`;
ordinary match pages, summaries, push receipt and polling do not opt in. The
authenticated server projects the offered IDs itself; clients never submit them.
Only active viewers in an open rating window receive a receipt. The event is
private workflow state, not added to public DTOs.

Marked reads bypass the client conditional-read cache and server match-validator
shortcut. Even `If-None-Match: *` cannot skip acknowledgement. Responses use
private/no-store. The read captures its start time so a candidate introduced while
the read is in flight cannot be acknowledged by a stale snapshot. Recording and
early reveal serialize with roster/submission changes on the existing match lock.
The route checks early reveal after recording, then reloads the match so the last
opener sees the revealed state. This adds one detail reload on explicit rate-screen
loads, not another client request or ordinary match-page polling.

Older installed clients without the marker can still rate a new player, or wait
for scheduled reveal. A server read receipt acknowledges a loaded rating screen;
it is not proof of browser paint or human attention. No migration, dependency,
configuration, scheduler change or visual UI change is needed.

## Mock parity

Mock getMatch has the same optional marker and stores private receipts. Rating
edits preserve their original submission timestamp. Automatic early reveal after
submission/marked reads and the explicit mock scheduler seam use the shared pure
gate; scheduled reveal keeps its original deadline behavior. Legacy fixtures with
no submission timestamp do not invent an earlier submission time.

## Validation

Focused validation covers shared gate boundaries, all mock behavior, real migrated
PostgreSQL rating/attendance/notification paths, route/cache boundaries and mobile
HTTP/rating projections. Database witnesses include late add, backdated vouch,
opening one by one, rating instead of opening, stale receipt, rating edits,
non-active viewers/closed windows, and scheduled reveal despite unseen candidates.
The existing no-late-add and non-playing-member early-reveal cases remain green.
The fixture factory now stamps original roster creation at kickoff, rather than
using the machine's current date alongside its historical submission clock.

No full release or whole database suite, real-account/device interaction,
production database access, deployment or OTA publication performed. No new
screenshots: visual presentation is unchanged.

Validation totals: 664 passing tests across 49 focused files (427 shared/mock,
31 web route/unit, 100 mobile HTTP/cache/rating, 106 database integration).
Shared, mobile and web typechecks and `git diff --check` pass. Two mutations were
killed and restored: bypassing the database gate fails both late add/vouch
witnesses; accepting a stale receipt fails the shared timestamp witness.

Next owner: Claude New, merge seat (assign reviewer).
Required reasoning: medium.
Immediate next action: independently review availability/receipt timestamps,
first-submission preservation, marked-read cache behavior and scheduled bypass.
Blocker/approval: review acceptance and merge gate; separate explicit owner
confirmation before main merge or publication.
