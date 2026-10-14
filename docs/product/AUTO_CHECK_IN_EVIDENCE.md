Status: submitted

# Card #222 — automatic check-in and notification action

Branch: `codex-new/auto-check-in` from `origin/feature/matchday` at `47c7d154`.
Reviewer: Codex Third · medium.

## Result

- On launch, foreground, Home load, or match-page focus, the native app considers only an
  `in`, unchecked viewer inside the match check-in window. It reads existing foreground
  permission without requesting it, obtains one foreground location, quietly ignores an
  outside/inaccurate reading, and submits through the existing check-in endpoint.
- Each match can be claimed once per foreground app-open session. A successful automatic
  check-in announces `You’re checked in at <venue>` and refreshes the active Home/match surface.
- Build 20 registers the `match_checkin` Expo notification category with an `I'm here` action.
  The action foregrounds the app, resolves the match, and runs check-in without requesting new
  permission. Missing permission/services, inaccurate location, and outside-radius results land
  on the existing check-in screen with a reason and its normal manual recovery.
- The APNs `aps.category` key is present only for `final_20m` and `checkin_nudge`. Old clients
  ignore the additive key.

## Boundaries

- No background task, background location permission, new package, native module, app config,
  migration, or production action.
- Expo SDK 57 references used:
  - https://docs.expo.dev/versions/v57.0.0/sdk/location/
  - https://docs.expo.dev/versions/v57.0.0/sdk/notifications/

## Verification

- Scoped behavior: 4 files / 34 tests passed.
- Typecheck: all four workspace packages passed.
- Fast gate: 329 files / 3,040 tests passed.
- Release gate and collection parity: 376 files / 3,744 tests passed.
- iOS runtime resolution: `0b4273df76854eac2dc3fe993d7ef03aaaf4836d` — unchanged from build 20.

The pure witnesses cover window/membership gating, one attempt per app open, outside-radius and
inaccurate no-op behavior, notification-action routing, and APNs category scoping.
