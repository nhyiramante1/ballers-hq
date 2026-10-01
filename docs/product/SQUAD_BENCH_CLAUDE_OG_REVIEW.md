Status: accepted with one fix

# Claude OG review — per-squad benches

Reviewed `codex-new/squad-bench` at `63de97c` (based on `feature/matchday` at `082e2a5`). Codex Third,
the usual reviewer, is out on its weekly limit.

## Accepted

- **Capacity:** `decideRsvp`, `decideAddPlayer` and guest approval keep every confirmation `in`;
  `maxPlayers` limits the pitch only. No path creates a waitlist row.
- **Per-side cap:** generated squad sides start their earliest confirmations up to
  `floor(maxPlayers / 2)`; a null maximum leaves both sides uncapped (`fillLineupFormation`,
  `squadSidesGrow`).
- **Side-scoped refresh:** staleness is judged per squad and only the changed side is regenerated;
  the other side keeps its exact players, positions and ordinals. Generated sides keep following
  their roster after lock, so a drop moves up the earliest bench player of the same squad.
- **Legacy rows:** every verified `waitlist` row is absorbed into `in` with `rsvpAt` kept. The
  absorption records `rsvp.promoted` events only; nothing turns them into pushes (as for ordinary
  matches since Sep 30).
- **App:** the add-player prediction uses the viewed squad's confirmed count and half the cap; the
  late drop-out copy says the squad's own bench moves up; guest approval is not capacity-gated.
  Installed builds keep parsing (no contract change); their stale waitlist copy disappears with the
  live update.

## Fixed in review

- `apps/web/src/app/check-in-invite-wiring.test.ts` still guarded the Sep 30 rule ("waitlist copy
  and guest-cap refusal for a real away squad") and failed on this branch. It now guards the new
  rule: no waitlist in the prediction, half the cap for the viewed squad, guest approval ungated.
  Mutation: restoring `usesWaitlist: match.awaySquad != null` in the match screen fails it.

## Validation

Integration tree (`feature/matchday` + this branch): database 650/650, typecheck passed; the fast
suite's one failure was the stale guard above, fixed here.
