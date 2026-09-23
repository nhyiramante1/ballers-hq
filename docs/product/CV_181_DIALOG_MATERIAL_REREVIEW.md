# CV-181 dialog material correction re-review

Status: accepted
Reviewer: Codex OG, High
Reviewed branch: `claude-og/cv-181-dialog-material`
Reviewed commit: `1d9f58a`
Prior held checkpoint: `a3abf96`

## Verdict

Accept the corrected CV-181 dialog material checkpoint. The correction closes the prior false-green:
the iOS blur, opaque non-iOS raised surface, and lighter hairlines are now independently observable,
and the original combined regression fails all three material cases. The existing 44-point geometry
and five pinned update-gate behaviors remain green.

The correction also makes `withAlpha` expand three-digit hex colours before applying alpha. This is
a bounded hardening of the material helper; the active shared `panelRaised` and muted-foreground
tokens are six-digit values, and their expected rendered values remain directly asserted.

No production code, package declarations, lockfile, tests, runner behavior, or author-branch state
changed during this review.

## Independent mutation replay

Each mutation was applied to `alert-dialog.tsx`, run against the focused component suite, and fully
restored before the next mutation:

- forcing the iOS blur branch off failed `blurs on iOS, over a translucent raised surface`;
- replacing only the non-iOS `backgroundSelected` fallback with `backgroundElement` failed
  `falls back to the opaque raised surface where blur is unavailable`;
- replacing only the `textSecondary`-derived separator with `theme.border` failed
  `draws the hairlines from the secondary text colour, not the border token`;
- applying the original combined regression failed all three material tests, with the other nine
  component tests still passing.

The platform helper restores the original `Platform.OS` descriptor in `finally`, so the iOS and
Android cases do not leak platform state into later tests. The inspectable `BlurView` mock preserves
the element type and allows the suite to verify its intensity and tint rather than mocking the
required material out of existence.

## Checks

- Synced the worktree from the committed frozen lockfile with `pnpm install --frozen-lockfile`;
  `expo-blur` is present and no tracked file changed.
- Mobile scoped typecheck: 0 errors.
- Clean focused run: 2 files / 22 tests passed.
- Individual material mutations: each failed its intended material test.
- Original combined mutation: 3 material tests failed / 9 unaffected tests passed.
- Collection parity: exact at 214 files.
- `git diff --check` passed after all mutations were restored.
- The full release suite was not run; this was a scoped correction re-review and the Build 18 hold
  still prevents integration.

**Next owner:** Codex OG as independent reviewer/merger once the release owner clears the hold.
**Required reasoning:** High for integration and the release-risk boundary.
**Immediate action:** Record `1d9f58a` as accepted and park the exact checkpoint without further
changes.
**Following-stage blocker:** Do not integrate CV-181 until the release owner explicitly records
Build 18 clearance and designates the normal merge lane.
