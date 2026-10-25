# #376 — Full time prominence

Codex OG, 2026-10-24. Branch `codex-og/full-time-prominence`, base `72f52888`.

At two hours after kickoff, an authorized controller sees a warning/amber Full time
callout first in the narrow match content and first in the wide context rail, above
status/check-in. Before that boundary the existing secondary control and position
are unchanged. There is exactly one control. The existing confirmation dialog and
pending guard remain; elapsed time neither grants permission nor ends the match.
Ended/completed/settled/cancelled matches suppress it even with stale capabilities.

The screen already updates `now` every 30 seconds. This rule consumes that state,
so the callout appears on the first tick at/after two hours without another request
or refresh. No server, contract, dependency, native config or polling change.

## Validation

51 focused tests pass across:

- `apps/mobile/src/view-models/full-time-prominence.test.ts`
- `apps/mobile/src/screen-tests/match-result-actions.test.tsx`
- `apps/mobile/src/view-models/check-in-prompt.test.ts`
- `apps/mobile/src/view-models/live-match.test.ts`
- `apps/mobile/src/components/match/check-in-callout.test.tsx`

`pnpm --filter @campus-ball/mobile typecheck` and `git diff --check` pass.
No whole release/database suite was run for this app-only presentation change.
Tests cover the exact boundary, future/invalid kickoff, denied/missing permission,
terminal/stale state, narrow and wide ordering and uniqueness, and the unchanged
two-step confirmation action. The clock test explicitly invokes the real screen
effect under fake timers, feeds its emitted Date into the same loaded screen, and
checks cleanup. It is not an end-to-end mounted lifecycle test.

## Visual evidence

393 × 852 browser captures, light/dark, immediately below/above the threshold:

| Theme | Before (119 minutes) | After (121 minutes) |
| --- | --- | --- |
| Light | ![Light before](assets/full-time-prominence/light-before.jpg) | ![Light after](assets/full-time-prominence/light-after.jpg) |
| Dark | ![Dark before](assets/full-time-prominence/dark-before.jpg) | ![Dark after](assets/full-time-prominence/dark-after.jpg) |

These use the actual match screen, Screen shell, FullTimeControl, Section,
ActionButton, ThemedText and CheckInCallout rendered through React Native Web with
fictional review fixtures. The existing composition harness stubs routing, data
hooks, icons, Back/status chrome, matchup strip, pitch, roster rows, RSVP and share
controls. Thus missing crests/pin glyphs/roster are harness omissions, not shipped
UI changes. System-font fallback is explicit. These are not live-account or native
device screenshots, and static previews do not exercise taps. Captures show the
full control above check-in with no overlap; measured page width is 393px with no
horizontal overflow. Wide placement is proved by composed-screen tests, not a
wide screenshot. Reproduce local HTML by setting `FULL_TIME_VISUAL_DIR` while
running the composed-screen file; no fixture route ships in the app.

Next owner: Claude New, merge seat (assign reviewer).
Required reasoning: medium.
Immediate next action: independent review of threshold, placement and screenshots.
Blocker/approval: review acceptance and merge-seat gate; separate explicit owner
confirmation before main merge or app/OTA publication. No deployment performed.
