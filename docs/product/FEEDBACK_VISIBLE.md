# Visible feedback entry points (#337)

Base: current main a6d5f6fc. Branch: codex-third/feedback-visible.

## Behavior

- Profile starts with a compact Send feedback action and the line "Found a bug or have an idea? Tell us."
- Both phone and wide layouts use the same component, before the player card and first-visit hint.
- The organising Account tab has the same top action. The old wide-rail duplicate is removed.
- Home ends with "Something off or missing? Send feedback ›", after match content, history and Your run.
- Fixtures, the organising Home, has the same footer. Empty, signed-out and error content do not gate it.
- Account keeps its existing settings row, now named Send feedback. Its existing wide-tab suppression remains.
- All actions navigate to the existing /feedback screen. No popup, new request, dependency, native configuration or feedback-submission behavior is introduced.
- Targets retain the shared minimum touch size. Copy wraps instead of truncating on narrow screens.

## Actual-app evidence

The Expo web build renders the actual screens, components, fonts and fictional demo data,
not recreated HTML. These captures use 393 x 852 and 1440 x 1000 viewports.

| Surface | Light | Dark |
| --- | --- | --- |
| Profile top, phone | [Light](assets/feedback-visible/profile-top-phone-light.png) | [Dark](assets/feedback-visible/profile-top-phone-dark.png) |
| Home bottom, phone | [Light](assets/feedback-visible/home-bottom-phone-light.png) | [Dark](assets/feedback-visible/home-bottom-phone-dark.png) |
| Profile top, wide | [Light](assets/feedback-visible/profile-top-wide-light.png) | [Dark](assets/feedback-visible/profile-top-wide-dark.png) |
| Home bottom, wide | [Light](assets/feedback-visible/home-bottom-wide-light.png) | [Dark](assets/feedback-visible/home-bottom-wide-dark.png) |

Reproduce with the existing mobile start command on port 8157, then run
scripts/feedback-visible-render.cjs from the repository root. Set PLAYWRIGHT_LIBRARY to
an already installed Playwright package; FEEDBACK_PREVIEW_URL optionally overrides the local URL.
The script enters the fictional demo, dismisses its existing OG-badge reveal, checks both
feedback destinations and records browser-results.json. It never sends a report or signs in.
No horizontal overflow, page errors or feedback POSTs occurred in the four playing-mode checks.
Organising-mode checks also pass at 393 and 1440 pixels: both Fixtures and the Account
tab navigate to the same feedback screen. All eight captures were visually inspected.

## Validation and limits

Source-render tests cover both component navigation callbacks, phone/wide Profile placement,
Home after match and empty content, and the organising Fixtures footer. The actual browser
checks complement the static tests; static markup alone is not a device-layout test.

Checked 2026-10-21. Focused tests: 41 passing across four files. All four workspace
typechecks pass, with mobile checked again after the final test edit. Final exact-tree
fast gate: 452 files / 4,034 tests PASS with two workers.
The first broad run had an unrelated Sharp/VIPS poster-rendering failure. That file
passed all three tests in isolation, and the next full bounded run passed. An initial
unbounded worker pool stalled and was stopped; no source workaround was applied.

No physical iOS/Android device or simulator was available on this Windows host. This is
source-only UI work intended for an owner-controlled over-the-air publish after review;
no publish, deployment, main push or merge is authorized by this handoff.

Standalone ESLint could not run because this checkout has no configured eslint.config file.
No formatter or linter configuration was added for this task.
