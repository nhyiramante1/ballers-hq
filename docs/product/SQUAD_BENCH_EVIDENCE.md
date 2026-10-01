Status: submitted

# Squad-v-squad matches use one bench per squad

Branch `codex-new/squad-bench`, based on `origin/feature/matchday` at `082e2a5` with start
commit `24ac36a`.

## Settled behavior

- A squad-v-squad confirmation is always persisted as `in`; `maxPlayers` limits the pitch rather
  than attendance. RSVP, host addition, and guest approval no longer create or enforce one shared
  waitlist.
- Each generated squad side places its earliest confirmations up to
  `floor(maxPlayers / 2)`. A null maximum leaves both sides uncapped.
- A later confirmation remains verified and confirmed on that persisted squad's bench. When a
  starter drops, only the earliest bench player from the same squad moves up.
- Generated sides refresh before and after lock. A manual or unstarted side is preserved, and a
  refresh on one generated side preserves the opposing side's exact players, positions, and
  ordinals.
- The first roster write absorbs every verified legacy `waitlist` row into `in`, including
  squad-v-squad rows. `squadId` and `rsvpAt` remain unchanged.
- The mock follows the same capacity, absorption, refresh, and side-ownership rules.

No schema, migration, production data, shared fixture, transaction boundary, or installed-client
contract changed.

## App evidence: both chairs

The accepted match screen and editor already derive their player pools from the viewed squad:
`benchPlayers(ownSidePlayers(...))` on the match screen and
`benchPlayers(editablePlayers(...))` in the editor. A new parameterized witness exercises the home
and away chairs independently and proves each sees only its own unplaced confirmed player.

The match screen's add-player prediction now uses the viewed side's confirmed count and half-match
cap, so it says bench at the correct squad boundary. Guest approval stays available at capacity.
The post-cutoff drop-out copy now says that someone from the viewer's squad bench moves up; it no
longer promises a shared waitlist.

No visual component or layout changed, so this batch has no new screenshot artifact; the evidence
is the same rendered bench component with explicit home/away input coverage.

## Database and parity witnesses

- An unlocked generated side grows when its squad gains a confirmation; a manual opponent remains
  byte-for-byte unchanged.
- At a per-side cap, the later confirmation stays unassigned. After lock, dropping a starter moves
  that same-squad bench player onto the pitch while the opponent's stored slots remain unchanged.
- Adding a player to an unstarted opponent does not start or revise that side.
- A real database legacy squad waitlist row becomes `in` on the next roster write while retaining
  its persisted side and exact `rsvpAt`.
- The mock/server parity probe covers threshold lock generation, at-risk drop and recovery, and a
  capped provisional guest bench.
- The database probe caught and drove one correction: an early implementation regenerated the
  unchanged opponent's positions while refreshing the changed side. Refresh ownership is now
  explicitly side-scoped.

## Mutation probes

Each mutation was applied alone, observed failing, and restored before the clean runs.

| Mutated rule | Witness that failed |
|---|---|
| Disable the half-match cap for generated squad sides | `grows each squad independently to half the match cap...` placed all five home players instead of three |
| Restore shared-capacity RSVP waitlisting | `keeps a squad-match newcomer confirmed...` received `waitlist` instead of `in` |
| Regenerate both generated sides during a one-side refresh | locked same-squad promotion changed the opponent's positions and ordinals |
| Restrict legacy absorption to one-roster matches | mock squad legacy row remained `waitlist` |
| Restore host-added waitlisting at capacity | `confirms a player for the bench...` received `waitlist` |
| Restore full-match guest refusal | `approves a new guest for the bench...` threw `match_full` |

## Validation

- Focused fast tests: **11 files, 435 tests passed**.
- Affected database tests: **7 files, 180 tests passed**. This includes lineup service and squad
  settings, RSVP, guest approval, player removal, status transitions, and mock/server parity.
- Workspace typecheck: shared, database, mobile, and web projects passed.
- `git diff --check`: clean.
- The full release suite was not run; current author workflow assigns the full gate to the merger.

Next owner: Claude OG
Required reasoning: Sol Medium
Immediate next action: one-round review of capacity paths, side-scoped refresh, legacy absorption,
mock/server parity, and both-chair app evidence.
Following-stage blocker: independent acceptance before merge into `feature/matchday` or `main`.
