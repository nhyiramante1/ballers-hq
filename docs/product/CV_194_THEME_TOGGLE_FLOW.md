# CV-194 theme toggle flow rework

Status: ready for independent review
Author: Codex OG, Medium
Branch: `codex-og/cv-194-theme-toggle-flow`
Base: `origin/main` at `aae5db3`

## Outcome

The shared mobile `Screen` now renders the theme toggle as the first item in its content column,
aligned right. It participates in normal layout and scrolls away with the page, so it cannot cover
Squad's Manage control or another screen's top-right content.

The Account APPEARANCE control and the web tab-header control are unchanged.

## CV-140 modal decision

Keep `presentedAsModal` and its three route call sites. Moving the toggle from an overlay into flow
does not change iOS sheet composition: the presenting screen remains visible behind the sheet. If
the sheet mounted another toggle, both controls would still be visible. `presentedAsModal` therefore
continues to suppress only the sheet's duplicate while the presenting screen retains its control.

The shared component test proves this branch directly: an ordinary `Screen` mounts one toggle and a
`presentedAsModal` screen mounts none. Removing the suppression makes that test fail.

## Removed floating-layout machinery

- Removed the absolute-positioned final child and its safe-area offset.
- Removed the corner reservation from the guest disclosure and pinned header.
- Removed the now-unused `MinTouchTarget` dependency from `Screen`.
- Replaced assertions for floating placement and reserved corners with the owner-selected flow
  boundaries. Test count was preserved and increased by one; no collection or runner behavior
  changed.

## Mutation evidence

- Adding `position: 'absolute'` to the new wrapper fails the non-absolute placement case.
- Rendering the toggle after the body fails the first-in-content case.
- Adding a second toggle to the pinned header fails the single-toggle/scroll-ownership case.
- Ignoring `presentedAsModal` fails the sheet-duplication case.

Each mutation was applied separately, run against `screen.test.tsx`, and restored before the next.

## Checks

- Focused Screen and trailing-tab-clearance suites: 2 files / 13 tests passed.
- Direct mobile typecheck: 0 errors.
- Collection parity: exact at 211 files.
- `git diff --check`: passed.
- Full release suite: not run; the author is limited to targeted checks.

**Next owner:** independent Codex reviewer.
**Required reasoning:** Medium; the owner settled the placement and the modal rule is directly pinned.
**Immediate action:** Review the scoped Screen/test diff and replay representative placement and
modal-suppression mutations.
**Following-stage blocker:** CV-194 must pass independent review before its normal merge lane; no
Build 19 release action is authorized by this branch.
