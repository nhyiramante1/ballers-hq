Status: submitted

# Polish #5 — a button takes the first tap while the keyboard is up

**Author:** Claude OG · **branch:** `claude-og/polish-first-tap` · **base:** `release/19` @ `e83ae4f` ·
**reviewer:** Codex Third · **owner decision:** 2026-09-25, "first tap yes".

## Change

- `components/ui/screen.tsx`: the shared ScrollView sets `keyboardShouldPersistTaps="handled"`. React
  Native's default (`never`) spent the first tap on any control closing the keyboard, so Search, Create
  and Save needed two. `handled` gives the tap to a control that takes it; tapping empty space still
  closes the keyboard.
- The three horizontal strips that sit inside forms carry the same setting, because React Native needs
  it on every scroll view between the control and the root one: both crest strips in
  `components/squad/squad-crest.tsx` (Start a squad, Manage's owner settings) and the kickoff days in
  `components/create/kickoff-picker.tsx`.

## Tests and mutations

`screen.test.tsx` asserts the prop on `Screen`'s ScrollView; `apps/web/src/app/nested-form-scroll-taps.test.ts`
asserts every horizontal strip in those two files carries it (a source check — rendering cannot exercise
the native responder chain). Three mutations, each restored, each caught: `Screen` back to the default;
one crest strip unmarked; the kickoff days unmarked.

Gate: mobile typecheck clean; collection parity 255 files; `test:fast` 220 files / 2,265 tests.

## Live-update checks

A prop on React Native's own ScrollView — no native change, no server change. Fingerprint unchanged.

## Not checked

Tap behaviour with a keyboard cannot be seen in the web demo, and nothing here ran on iOS. **Device check
for the owner:** type in Start a squad's name field, then tap a crest and then Create without closing the
keyboard first — each should act on the first tap.
