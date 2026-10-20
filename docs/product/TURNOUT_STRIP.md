# Turnout strip overflow (#311)

Superseded by [one clear count with plain-language notes (#314)](TURNOUT_CLEAR.md). These frames retain the original #311 evidence.

Base: `555626fb`. Branch: `codex-new/turnout-strip`.

## Fix

The confirmed/likely numbers are one group; the coming-later, pending and more-needed notes are a second independently wrapping group. The outer row wraps too, so notes sit underneath the numbers on a phone and alongside them when space permits. There are no fixed heights, line limits or ellipses on these items. A confirmed-only strip does not reserve an empty notes group.

The wide Home brief uses the same component in compact styling, including all applicable notes. Its accessibility label now includes every displayed note, as does the phone strip. Existing count rounding and filling-only more-needed rules are preserved.

## Before and after

Screenshots below are compiled renders of the real SquadNextMatch component and its real subcomponents through React Native Web in Chromium, not recreated layouts. Real app crests and shirts are used. A local deterministic fixture supplies 8 confirmed, around 7 likely, 1 coming later, 2 pending and 2 more needed. The wide baseline previously omitted pending/more-needed from the turnout row; the shared component now includes them.

Both themes were checked at 320, 375 and 393 px, with a confirmed-only case at 320 px and the wide brief at 1440 px. Browser checks assert the full accessibility label, every text item's horizontal and vertical bounds, no text overflow, phone notes below numbers, and no console/runtime errors. This is not a physical iPhone capture; the native iOS export is checked separately. The wide countdown is live and can differ between frames.

| Case | Before | After |
| --- | --- | --- |
| 320 px, all, light | ![Before](assets/turnout-strip/before-320-all-light.png) | ![After](assets/turnout-strip/after-320-all-light.png) |
| 375 px, all, light | ![Before](assets/turnout-strip/before-375-all-light.png) | ![After](assets/turnout-strip/after-375-all-light.png) |
| 393 px, all, light | ![Before](assets/turnout-strip/before-393-all-light.png) | ![After](assets/turnout-strip/after-393-all-light.png) |
| 320 px, confirmed, light | ![Before](assets/turnout-strip/before-320-confirmed-light.png) | ![After](assets/turnout-strip/after-320-confirmed-light.png) |
| 1440 px brief, all, light | ![Before](assets/turnout-strip/before-wide-all-light.png) | ![After](assets/turnout-strip/after-wide-all-light.png) |
| 320 px, all, dark | ![Before](assets/turnout-strip/before-320-all-dark.png) | ![After](assets/turnout-strip/after-320-all-dark.png) |
| 375 px, all, dark | ![Before](assets/turnout-strip/before-375-all-dark.png) | ![After](assets/turnout-strip/after-375-all-dark.png) |
| 393 px, all, dark | ![Before](assets/turnout-strip/before-393-all-dark.png) | ![After](assets/turnout-strip/after-393-all-dark.png) |
| 320 px, confirmed, dark | ![Before](assets/turnout-strip/before-320-confirmed-dark.png) | ![After](assets/turnout-strip/after-320-confirmed-dark.png) |
| 1440 px brief, all, dark | ![Before](assets/turnout-strip/before-wide-all-dark.png) | ![After](assets/turnout-strip/after-wide-all-dark.png) |

## Verification

- Focused turnout/timeline tests: 2 files, 12 tests passed. Coverage includes phone and wide layouts, all five items and full labels, confirmed-only, non-filling and zero likely.
- Mobile TypeScript check passed.
- Test collection parity passed: 489 files.
- Browser matrix passed: 10 before and 10 after frames.
- Full fast suite: 431 files, 3,873 tests passed.
- Native iOS production bundle export passed (2,309 modules); no update was published.

No deployment, EAS update, production database changes, native configuration changes or dependency changes. Physical-device validation remains unperformed.

Next owner: Claude OG, medium reasoning, review the feature branch. Owner approval and device validation are required before publication.
