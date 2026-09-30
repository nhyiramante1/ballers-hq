Status: submitted

# Off-app matches use the bench beyond the maximum

Branch `codex-third/offapp-bench`, based on `origin/feature/matchday` at `3737e10`.

## Settled behavior

A match against a typed off-app opponent has one in-app roster. Its `maxPlayers` is pitch capacity,
not attendance capacity, exactly like an in-squad ball: later confirmations remain `in`, receive
reminders/check-in/rating treatment, appear in the bench list, and move into the lineup in RSVP order
when a starter drops. Only squad-v-squad retains its shared-capacity waitlist.

The same boundary now governs every write and presentation path:

- member RSVP (`decideRsvp`);
- host-added players;
- public guest approval;
- legacy waitlist absorption on the next roster write;
- mock RSVP, add-player, approval, and roster refresh;
- the match screen's add-player prediction and guest-approval availability.

The existing accepted `You're in · on the bench` badge, bench roster, and add-player bench copy are
reused. No new visual primitive or layout was introduced. Drop-out copy already keyed the waitlist to
the presence of an away squad, so off-app matches continue to say that dropping opens a pitch place
for the bench.

## Legacy rows and ordering

For a match without an away squad, the first roster write changes every verified legacy `waitlist`
row to `in` while preserving `rsvpAt`. The server and mock both do this. The existing lineup refresh
then selects the earliest confirmations up to `maxPlayers` and records the rest as the bench. There is
no schema or data migration and no one-off production write.

## Witnesses

- Real database, typed opponent, max 3: the fourth confirmation is `in` with no team/slot; after a
  starter drops, that fourth player is assigned to team A and receives a lineup position.
- Real database legacy typed-opponent row: the next roster write changes `waitlist` to `in` without
  changing its original `rsvpAt`.
- Pure server decision: a full typed-opponent match returns `in`; a full squad-v-squad match still
  returns `waitlist`.
- Mock: off-app RSVP, host addition, and guest approval all remain confirmed beyond the cap; a full
  squad-v-squad guest approval still returns `match_full`.
- Mobile: off-app add-player availability predicts the bench, guest approval remains available, and
  the existing confirmed-bench badge renders `You're in · on the bench`.

## Mutation and validation

- Required mutation: restoring `match.opponentName != null` to `decideRsvp`'s waitlist guard failed
  the typed-opponent decision witness (`waitlist` received instead of `in`). The mutation was removed
  before the clean runs.
- Focused: **9 files / 299 tests passed**.
- Fast gate: **297 files / 2,822 tests passed** in **29.14 seconds**.
- Database gate: **43 files / 647 tests passed** in **465.76 seconds**.
- TypeScript: shared, database, mobile, and web projects passed via direct compiler invocations. The
  worktree's root `node_modules` remains the known junction into `campus-ball-live`; it was not
  altered or repointed.
- `git diff --check`: clean.

Next owner: Codex New
Required reasoning: Sol Medium
Immediate next action: one-round review of the off-app bench boundary and database witness.
Following-stage blocker: acceptance, merge-seat integration, owner go for `main`, then the
owner-controlled live update. No migration is required.
