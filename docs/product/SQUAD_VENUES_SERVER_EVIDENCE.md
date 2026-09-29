Status: submitted

# Squad pitches — server evidence

Branch: `codex-third/squad-venues-server`.

Base: `feature/matchday` through `9c4c3a93` (the current feature tip at final verification).

## Delivered

- Generated migration `0033_squad_venues.sql` adds nullable squad ownership, adding-user attribution,
  pitch count with its 1–12 constraint, the squad index, and the venue moderation target. Existing
  venue rows remain Recommended. The migration was generated with Drizzle and was not applied.
- Authenticated venue listing returns active Recommended venues followed by active pitches belonging
  to every squad the viewer has joined. Squad pitch attribution is projected as the squad name.
- Owners and managers can add a squad pitch. Members and strangers receive distinct refusals;
  archived and suspended squads cannot add one; names use the shared name filter.
- The 150 m Haversine duplicate check returns the caller-visible nearby venues in the typed 409
  details. Explicit confirmation creates the pitch with a 200 m check-in radius.
- Ordinary and squad match creation accepts only Recommended venues or pitches belonging to a squad
  the actor has joined. Competition scheduling additionally accepts a pitch belonging to any entered
  squad. The rule is identical from home and away member chairs.
- Venue reports use a fourth mutually-exclusive moderation target with idempotent open-report storage.
- Mock and HTTP clients implement the same creation, scoping, scheduling, reporting, and typed-error
  behavior. The two endpoint-only errors use a separate additive schema, preserving the build-18
  fingerprint of the global error enum.

## Verification

- Exact collection parity: **327 files**.
- Four source-current typechecks passed: shared, database, web, and mobile. The normal pnpm wrapper
  could not bootstrap in this worktree because its `node_modules` is an intentionally external local
  junction; direct TypeScript invocations used explicit paths to this branch's shared/database source.
- Release suite after the compatibility correction: **327 / 327 files, 3,353 / 3,353 tests passed**
  in **159.89 seconds**.
- Restored focused pass: **10 files, 89 tests passed**.
- Home/away chair witness: each squad member can use their own squad pitch and is refused the other
  squad's pitch; Recommended venues remain usable by both.

## Mutation replay

Each mutation was applied alone, observed red, and restored before the final focused pass.

| Broken rule | Witness result |
|---|---|
| Refuse every role, including owner/manager | Venue database suite failed 3 / 6 |
| Bypass the 150 m nearby conflict | Nearby witness failed 1 / 6 |
| Admit a match actor to another squad's pitch | Home/away venue authorization failed 1 / 1 |
| Admit an unentered squad's pitch to a competition | Competition venue authorization failed 1 / 1 |
| Omit `target_venue_id` from a venue report | Moderation database suite failed 1 / 8 on the one-target constraint |
| Widen the build-18 global error enum | Build-18 wire fingerprint failed; endpoint errors moved to a separate additive schema |

No migration was applied. No production, deployment, `main`, or feature-base state was mutated.

Reviewer: Claude OG.
