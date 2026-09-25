Status: accepted

# Polish #5 first-tap review

Reviewed `claude-og/polish-first-tap@86db473` on current `release/19` under the one-round polish
protocol.

## Finding fixed by the reviewer

The submitted change correctly covered the shared `Screen`, the quick-day strip, and both crest
strips, but its source inventory only searched literal horizontal `<ScrollView>` elements. Two
interactive nested scroll views reachable from forms were therefore omitted:

- the `Animated.ScrollView` time wheel inside `KickoffPicker`; and
- the squad-selector option sheet, used from Create and Manage screens that also contain inputs.

Both could still spend a first child tap dismissing an open keyboard. This was a P2 completeness
gap, so the reviewer added `keyboardShouldPersistTaps="handled"` to both and widened the inventory
test to cover ordinary and animated nested scroll views. The tour pager is intentionally excluded:
it is not inside a form and has no keyboard-producing input.

## Evidence

- Focused restored checks: `screen.test.tsx` and `nested-form-scroll-taps.test.ts`, **2 files / 18
  tests passed**.
- Independent mutations: removing the prop from the time wheel failed the kickoff-picker row;
  removing it from the squad-selector sheet failed the squad-selector row. Each mutation was
  restored.
- The author's three original mutations remain covered by the widened inventory.
- No visual judgment was made; this change only affects native keyboard/tap responder behavior.

## Gate

- `pnpm typecheck`: all four workspaces passed.
- Single `pnpm test:release`: collection parity **256 files**; **256 files / 2,817 tests passed** in
  144.95 seconds.
- iOS fingerprint: **`ab3869727b5e605fa7593423f79b20e88b486b4b`**, exactly Build 19's value.

The review branch is accepted with the reviewer-owned P2 correction and is ready for the merge seat.
