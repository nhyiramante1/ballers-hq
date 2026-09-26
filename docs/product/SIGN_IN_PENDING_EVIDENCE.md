Status: accepted with fixes

# Sign-in: only the button you pressed looks pressed — polish #8

**Author:** Claude OG · **input:** `claude-og/sign-in-pending` @ `7278ca8` · **author base:**
`release/19` @ `82885f8` · **settled review base:** `release/19` @ `09c063d` · **reviewer:**
Codex New · **review branch:** `codex-new/review-sign-in-pending` · ships by EAS live update (JS only).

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
  second tap can land before the render that sets it. Both controls are disabled once state commits.
- `ActionButton` keeps its existing default. Its new opt-in presentation switch is used only here, so
  every existing disabled control still dims exactly as before.

## Reviewer fix

The submitted Google control stayed genuinely enabled while Apple was opening and relied solely on the
ref to ignore its press. It therefore looked and was announced as available but silently did nothing.
`ActionButton` now has an opt-in `dimWhenDisabled` presentation switch (default unchanged): Google is
actually disabled for touch and assistive technology while Apple is in flight, without receiving the
misleading disabled dim. The ref remains the guard for two taps before the state update commits.

## Evidence

- `view-models/sign-in.test.ts` — the dim rule (Google not dimmed for Apple, dimmed for itself, nothing
  when idle) and the status line.
- `screen-tests/sign-in-pending.test.tsx` — the real screen, statically rendered: with Apple in flight
  Google's visual style is identical to idle while its accessibility state is disabled; the status line
  appears only for Apple; Google's own flight still dims and labels it.
- `apps/web/src/app/sign-in-single-flight.test.ts` — source check of the guard's wiring (a static render
  cannot tap; the repo's precedent for native wiring is `nested-form-scroll-taps.test.ts`).
- **Mutations, six, all killed:** screen dims Google on any pending; rule dims on any pending; status line
  not rendered; status says nothing; guard removed; guard never released. The review additionally pins
  both halves of the accessibility correction: removing actual disabled state or restoring the dim fails
  the real-screen witness.
- **Reviewer gate:** focused **3 files / 20 tests**; four package typechecks clean; exact collection
  parity **262 files**; the single full release run **262 files / 2,854 tests** in **124.68 s**.
  Database and concurrency are untouched (no server change). The author measured fingerprint
  **`ab3869727b5e605fa7593423f79b20e88b486b4b` = build 19**; the settled review adds only TypeScript, tests and this document,
  with no native input or dependency change.
- **Web demo:** it cannot show an in-flight state. The local browser preview short-circuits `signIn` with
  its "not connected" message before `pending` is set, so the static render above stands in for the screenshot.
- **Home / away chair check:** not applicable to authentication UI; this change reads no match, squad,
  lineup or chair identity. The screen boundary was instead checked in idle, Apple-pending and
  Google-pending states.

## Rule 7

Sign-in has no lifecycle beyond the flow itself. Checked: cancelling Apple's sheet or Google's browser
(`outcome.ok === false`, message `null`) releases the guard and clears `pending`, so the screen is not left
dead; a provider error does the same and shows the error; success navigates away, which unmounts the screen
and the ref with it. "Browse the demo app" and "Back to entry choices" were never gated and are not now.
