# Clear turnout count (#314)

Base: main `c795d6ec`. Branch: `codex-new/turnout-clear-count`.

This branch starts fresh from main. It does not include the rejected, unmerged #313 five-column design.

## Design and semantics

There is one headline headcount: a large 8 above “of 10 confirmed” while filling and still short. “2 more to lock” sits on the right in primary colour, with a thin progress bar driven only by confirmed players. After lock or once the target is met, the caption is simply “confirmed”, and the lock target and bar disappear.

Everything else is a single secondary text block, joined with middle dots and allowed to wrap naturally:

> About 7 expected to show · 1 more coming late · 2 guests awaiting approval

The estimate is not another headcount. “More coming late” explicitly describes players outside the confirmed count; guest wording says approval is pending. Null estimates and zero additional counts are omitted; singular guest grammar and a genuine zero estimate are preserved.

Home and the existing single-squad MatchLockProgress now share turnoutNotes and moreToLock copy helpers. The match screen retains its existing lock-state logic, progress layout and separate squad-versus-squad branch, while using the same explanatory notes. Its accessible label also includes those notes.

The wide Home brief uses the same count and notes. Its “more to lock” remains solely on the readiness line, preserving the #311 merge fix; the strip does not repeat it. The count's accessibility label is the same complete visible wording, not abbreviated column names.

## Real-component renders

These screenshots compile the real SquadNextMatch and subcomponents through React Native Web in Chromium. Native image/theme boundaries use local adapters, with the real app shirt/crest assets. They are not recreated HTML layouts. Before frames are current main c795d6ec, not #313. The local fixture shows all notes, confirmed only, and locked at both 320 and 393 px, light and dark, plus a wide Home brief. The live wide countdown may advance between captures.

Browser checks verify the complete accessible sentences, a single count group, full note wording, no clipped/overflowing text, progress at 80% for 8/10, no progress after lock or at threshold, and one lock-target occurrence on the appropriate row. No console/runtime errors were recorded. These are browser renders, not physical iPhone captures.

| Width / state / theme | Before | After |
| --- | --- | --- |
| 320 px / all / light | ![Before](assets/turnout-clear/before-320-all-light.png) | ![After](assets/turnout-clear/after-320-all-light.png) |
| 320 px / confirmed / light | ![Before](assets/turnout-clear/before-320-confirmed-light.png) | ![After](assets/turnout-clear/after-320-confirmed-light.png) |
| 320 px / locked / light | ![Before](assets/turnout-clear/before-320-locked-light.png) | ![After](assets/turnout-clear/after-320-locked-light.png) |
| 393 px / all / light | ![Before](assets/turnout-clear/before-393-all-light.png) | ![After](assets/turnout-clear/after-393-all-light.png) |
| 393 px / confirmed / light | ![Before](assets/turnout-clear/before-393-confirmed-light.png) | ![After](assets/turnout-clear/after-393-confirmed-light.png) |
| 393 px / locked / light | ![Before](assets/turnout-clear/before-393-locked-light.png) | ![After](assets/turnout-clear/after-393-locked-light.png) |
| 320 px / all / dark | ![Before](assets/turnout-clear/before-320-all-dark.png) | ![After](assets/turnout-clear/after-320-all-dark.png) |
| 320 px / confirmed / dark | ![Before](assets/turnout-clear/before-320-confirmed-dark.png) | ![After](assets/turnout-clear/after-320-confirmed-dark.png) |
| 320 px / locked / dark | ![Before](assets/turnout-clear/before-320-locked-dark.png) | ![After](assets/turnout-clear/after-320-locked-dark.png) |
| 393 px / all / dark | ![Before](assets/turnout-clear/before-393-all-dark.png) | ![After](assets/turnout-clear/after-393-all-dark.png) |
| 393 px / confirmed / dark | ![Before](assets/turnout-clear/before-393-confirmed-dark.png) | ![After](assets/turnout-clear/after-393-confirmed-dark.png) |
| 393 px / locked / dark | ![Before](assets/turnout-clear/before-393-locked-dark.png) | ![After](assets/turnout-clear/after-393-locked-dark.png) |
| 1440 px wide / light | ![Before](assets/turnout-clear/before-wide-all-light.png) | ![After](assets/turnout-clear/after-wide-all-light.png) |
| 1440 px wide / dark | ![Before](assets/turnout-clear/before-wide-all-dark.png) | ![After](assets/turnout-clear/after-wide-all-dark.png) |

## Shared match-screen copy check

The existing MatchLockProgress was also rendered at 320/393 px in both themes after sharing the notes. Text bounds and overflow checks passed. These extra frames verify the affected match-screen component, without changing squad-specific lock rules.

| Width | Light | Dark |
| --- | --- | --- |
| 320 px | ![Match lock light](assets/turnout-clear/after-match-lock-320-light.png) | ![Match lock dark](assets/turnout-clear/after-match-lock-320-dark.png) |
| 393 px | ![Match lock light](assets/turnout-clear/after-match-lock-393-light.png) | ![Match lock dark](assets/turnout-clear/after-match-lock-393-dark.png) |

## Verification and limits

- Focused turnout/timeline/side-lock tests: 3 files, 22 tests passed. Cases include full labels, guest grammar, zero/null estimates, confirmed-only, locked and threshold-reached states, and shared match-screen copy.
- The existing wide Home reachability test now expects the requested “more to lock” wording rather than the old “MORE NEEDED”.
- Mobile typecheck passed; collection parity passed for 489 files.
- Browser checks passed: 14 before and 14 after Home frames, plus four match lock frames.
- Local iOS production export passed. No EAS update was published.
- Full fast suite: 431 files, 3,879 tests passed.

No deployment, production database changes, native configuration changes or dependency changes. Physical-device visual validation remains unperformed.

Next owner: Claude OG, medium reasoning, review this branch instead of #313. Owner approval and device validation are required before publication.
