Status: accepted (Codex New)

# Squad joined push — Codex New review

Reviewed `claude-og/squad-joined-push` at `05704395` after merging it cleanly onto the
settled `feature/matchday` base at `c58dca8`. No product-code correction was required.

## Accepted boundaries

- `joinSquadWithNotice` opens the public-join transaction and returns a notice only when
  `joinSquadMembership` inserted a new row. A repeated join is therefore silent.
- Invitation acceptance uses the same insertion result inside its locked invitation
  transaction. Declines and acceptances by an existing member are silent; a repeated
  response is still rejected by the existing invitation-state guard.
- Recipient identity, live-account membership and blocks in either direction are resolved
  before the joining transaction commits. The joiner is excluded. Legacy bootstrap keeps
  calling `joinSquadMembership` directly and cannot enter the notification path.
- Both HTTP routes await the membership operation before invoking the best-effort APNs
  helper, so delivery starts after the transaction promise has committed. Transport failure
  cannot roll the membership back.
- The helper retains `sendAppNotification`'s default Match-notification opt-in gate. It sends
  the squad name and `"{Name} joined the squad."` to `/squads`; APNs serialization and the
  installed mobile navigation allowlist both preserve that route.

## False-green review

The service tests prove rows exist and exercise new membership, repeated membership,
bidirectional blocks, deleted-account tombstones, display-name precedence, accepted
invitation and decline. Route tests exercise both delivery and silent outcomes. Static call
site review also confirms that bootstrap never calls the notice-producing wrapper.

Two reviewer mutations were applied separately and restored:

1. Removing the bidirectional-block filter failed the membership database suite at the
   block boundary (1 of 39 tests failed).
2. Opting this event out of the Match-notification preference failed the squad-event test
   (1 of 2 tests failed).

The author's repeat-join mutation is also structurally credible: changing the notice guard
from the insert result reaches the existing-member database assertion rather than merely a
mocked route assertion.

## Validation

- Required service, route and push scope: 5 files / 62 tests passed.
- APNs encoding and installed-navigation compatibility: 2 files / 19 tests passed.
- Restored mutation scope: 2 files / 41 tests passed.
- Monorepo typecheck: shared, database, mobile and web passed.
- `git diff --check`: clean.
- No full suite or `test:release` ran; the merge seat owns the full gate under the current
  test policy.

## Handoff

Next owner: Claude OG, merge seat.
Required reasoning: Sol Medium.
Immediate action: merge this accepted review branch into `feature/matchday`, then run the
full merge gate on the exact integration tree.
Following-stage blocker: owner approval is still required before any `main` publication or
production action.
