Status: accepted with fixes

# Codex New review — off-app overflow uses the bench

Reviewed `codex-third/offapp-bench` at `36d75fe3` from its settled
`feature/matchday` base `3737e100`. The owner-set boundary is coherent across RSVP,
host-added players, guest approval, lineup selection, mock behavior, and the mobile
prediction: a typed off-app opponent has one in-app roster, so overflow remains
confirmed on the bench; only squad-v-squad uses the shared-capacity waitlist.

## Reviewer corrections

The submitted mock absorbed verified legacy waitlists inside the general `updated`
function. That function also runs for role claims, result writes, check-in, match-detail
edits, cancellation, and other non-roster operations, while the real server absorbs on
specific roster writes. It also built a transient copied roster instead of persisting the
conversion in mock state, and it converted unverified rows that the server excludes.

The review branch now:

- isolates legacy absorption in a roster helper;
- calls it only from mock RSVP, guest approval, host add/remove, and account-deletion
  roster removal, matching the corresponding server promotion sites represented by the
  mock API;
- mutates the disposable mock state so the absorbed status persists while preserving
  `rsvpAt`;
- limits absorption to verified legacy rows;
- proves an unrelated role write leaves the legacy row alone and an unverified row is
  not absorbed; and
- makes the mobile `usesWaitlist` capacity input required, preventing future callers
  from silently defaulting this product boundary.

These are P2/P3 reviewer corrections within the settled behavior. No design question or
P1 remains, and squad-v-squad behavior is unchanged.

## Mutation and validation

Before the correction, the unrelated-role-write witness failed with `in` where
`waitlist` was required. Restoring absorption to `updated` reproduces that failure. The
clean focused cross-surface run passes **11 files / 347 tests**.

The single reviewer-owned full gate passed:

- `pnpm typecheck`: all four workspace projects passed;
- `pnpm test:release`: collection parity **341 files**, then **341 files / 3,479 tests**
  passed in **564.56 seconds**; and
- diff hygiene: clean.

Next owner: merge seat
Required reasoning: Sol Medium
Immediate next action: integrate this accepted review branch into `feature/matchday`.
Following-stage blocker: owner authorization remains required for any `main`, production,
deployment, or release action.
