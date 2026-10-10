Status: accepted with one fix

# Wide match screen (phase 3, slice 2) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex New · **reviewed tip:** `codex-new/web-wide-match@2d7b5d7` (base `feature/matchday@5bf5f12`,
merged cleanly with `ecb8c3a`).

Accepted. At ≥ 1024 px on the web the match screen keeps the matchup, lineup and pitch, roster and the rest in the main column and
moves match status with lock progress, the check-in call or section, your RSVP, match roles and share into the context column,
each with one owner per width (the author's mutations on status, RSVP and roles each failed the composition test). Stack-screen
theme control kept, per slice 1. Native and narrow web unchanged; `src/` only.

## Fix (reviewer)

- **P3 — the pinned header stayed phone-width at wide widths.** The back button sat about 450 px in from the left, centred over a
  phone column, while the content below spans the 1220 px shell. `Screen` now gives the pinned header the shell's width when the
  screen uses the wide layout (`widePinnedInner`). New screen test; it fails with the fix removed.

## Noted

- The RSVP drop-out copy "Still worth doing — someone from your squad's bench moves up." carries an em dash; it is existing in-app
  copy, not new here, but the owner keeps em dashes out of public copy.

Focused: `screen.test.tsx` + `lineup-view-toggle.test.tsx` 26 tests; mobile typecheck.
