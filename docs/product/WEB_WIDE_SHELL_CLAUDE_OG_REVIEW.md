Status: accepted with one fix

# Web wide shell (phase 3, slice 1) — Claude OG review

**Reviewer:** Claude OG · **author:** Codex New · **reviewed tip:** `codex-new/web-wide-shell@fcd2943` (on
`feature/matchday@c346288`).

## Verdict

The slice matches option B: at web widths of 1024 px and above the tab bar spans the 1220 px shell, Home becomes a main column
plus a 330 px context column (check-in callout when it applies, the viewer's own squad with confirmed and bench counts, the next
match after this), and every native platform and narrow web keep the existing path (`usesWideWebLayout` needs both
`Platform.OS === 'web'` and width ≥ 1024). The check-in callout has one owner at each width, squad counts are viewer-side
(`ownSidePlayers`), and the author's mutations and full release run (349 files / 3,533 tests) are convincing. Runtime
`0b4273df…` per the author.

## Fix (reviewer)

- **P2 — the theme control disappeared on stack screens at wide widths.** `Screen` hid its control whenever `wideWeb`, on the
  premise that the wide tab bar now draws it. Only the tab screens sit under that bar; a match, Account, Create, Rate and the
  other stack routes do not, so at ≥ 1024 px they had no theme control at all (CV-123: every screen has one). Fixed with
  `WideTabBarThemeContext`, provided by `app-tabs.web.tsx` when the wide bar draws the control; `Screen` hides its own only
  inside that context. New screen test: a wide screen the tab bar does not cover keeps its control.

## Noted, not changed

- "Open squad" opens the Squad tab, which shows the selected squad; for a viewer whose next match belongs to another of their
  squads the card's name and the tab can differ. Small; worth a look in the Squad slice.
- No fresh local real-account capture (disclosed); the demo exercises the same contract and the phase-2 walk covered real data.

## Validation

Focused: `screen.test.tsx` + `web-wide-layout.test.ts` 23 tests; mobile typecheck.
