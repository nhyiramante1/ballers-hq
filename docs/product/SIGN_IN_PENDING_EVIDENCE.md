Status: submitted

# Sign-in: only the button you pressed looks pressed — polish #8

**Author:** Claude OG · **branch:** `claude-og/sign-in-pending` · **base:** `release/19` @ `82885f8` ·
**reviewer:** Codex New · ships by EAS live update (JS only).

**Owner, 2026-09-26:** *"when I click sign in with apple the sign in with google button is like selected/pressed instead."*

## Cause

`app/sign-in.tsx` disabled **both** buttons while either sign-in was in flight, so two OAuth flows cannot
overwrite each other's `state`. `ActionButton` draws `disabled` with the same dim as a press
(`(state.pressed || disabled) && styles.dimmed`), and Apple's button is drawn by Apple and shows neither.
Pressing Apple therefore changed exactly one thing on screen: Google dimmed, as if Google had been pressed.

## Change

- `socialButtonDimmed(provider, pending)` — a button dims only while **its own** sign-in is in flight.
  Google keeps "Opening…" and its dim for its own flow, unchanged.
- `socialSignInStatus(pending)` — "Continuing with Apple…" under the buttons while Apple is in flight,
  announced politely (`accessibilityLiveRegion`). Apple's button cannot say it; Google's label already does.
- **The one-flow-at-a-time rule is kept by an `inFlight` ref** in `signIn`, checked before `setPending` and
  released on every failure or cancellation, where `pending` is cleared. A ref, not `pending`, because a
  second tap can land before the render that sets it. Apple's own `disabled` is unchanged.
- `ActionButton` is untouched: a shared-component change would reach every screen for one screen's problem.

**Not done, and why:** Google is not marked disabled for screen readers while Apple is in flight.
`Pressable` lets an explicit `disabled={false}` override `aria-disabled` on native and on web (checked in
`react-native-web`'s `Pressable`, which writes `aria-disabled` from `disabled` after the spread props), so
marking it needs an `ActionButton` change. The live status line tells a VoiceOver user why a tap did nothing.

## Evidence

- `view-models/sign-in.test.ts` — the dim rule (Google not dimmed for Apple, dimmed for itself, nothing
  when idle) and the status line.
- `screen-tests/sign-in-pending.test.tsx` — the real screen, statically rendered: with Apple in flight
  Google's element is **byte-identical** to idle; the status line appears only for Apple; Google's own
  flight still dims and labels it.
- `apps/web/src/app/sign-in-single-flight.test.ts` — source check of the guard's wiring (a static render
  cannot tap; the repo's precedent for native wiring is `nested-form-scroll-taps.test.ts`).
- **Mutations, six, all killed:** screen dims Google on any pending; rule dims on any pending; status line
  not rendered; status says nothing; guard removed; guard never released.
- **Gate:** four typechecks clean; parity 259 files; fast 224 files / 2,293 tests. Database and
  concurrency untouched (no server change). **Fingerprint `ab3869727b5e…` = build 19.**
- **Web demo:** it cannot show an in-flight state. The local browser preview short-circuits `signIn` with
  its "not connected" message before `pending` is set, so the static render above stands in for the screenshot.

## Rule 7

Sign-in has no lifecycle beyond the flow itself. Checked: cancelling Apple's sheet or Google's browser
(`outcome.ok === false`, message `null`) releases the guard and clears `pending`, so the screen is not left
dead; a provider error does the same and shows the error; success navigates away, which unmounts the screen
and the ref with it. "Browse the demo app" and "Back to entry choices" were never gated and are not now.
