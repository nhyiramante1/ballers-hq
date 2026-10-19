# #288 — hints that read as hints

Author: Codex New. Branch: `codex-new/hint-style`, from main `667b2542`.
Reviewer: Claude OG, medium reasoning.

## Shared treatment

All five first-visit hints still render through `FirstVisitHint`:

| Hint | Existing placement |
| --- | --- |
| Say if you're in | Match, Your RSVP |
| Your squad | Squad tab |
| Your player card | Profile tab |
| Run a competition | Competitions tab |
| One round at a time | Competition detail, scheduling guidance |

The component now has a solid primary-tinted surface, a 4-point left accent,
a small decorative bulb and an explicit **TIP** caption. Text retains its full
contrast instead of using muted body copy. The outlined **Got it** button has a
44-point minimum touch target and an explicit dismiss accessibility hint. It
remains a button while staying quieter than filled primary actions. Twelve-point
padding and a wrapping, flexible heading keep the callout compact.

`hintSurfaceColor` blends 12% of the existing primary into the panel token. It
introduces no new palette colour, depends on no underlying parent surface and
is shared by every hint. Tested contrast in both themes is at least 7:1 for body
text and 4.5:1 for the caption/dismiss text. The existing hint IDs, copy, store,
load gate and dismissal logic are unchanged. Previously dismissed tips are not
reset by this styling update.

## Audit boundaries

- Home's `HowItWorks` and four-card `NewPlayerGuide` are empty-state tutorials,
  not compact first-visit callouts; their drawing/numbered-step presentation and
  existing appearance are retained.
- Lineup has placement instructions and drag/save notices, not another tip-card
  component. Check-in has functional permission/location/arrival messaging.
  Those messages keep their action/warning semantics rather than becoming tips.
- `HintRow` is an unused starter-code component; no live screen imports it.
- No new hints were added to Home, lineup or check-in, and no existing hint was
  moved. Every live dismissible first-visit hint receives this one shared style.

## Verification

- **162 mobile test files / 1,391 tests passed**; all four workspace typechecks
  passed; test collection parity **452 files**.
- New component tests cover all five IDs in both themes, actual tint consumption,
  the left accent, body/caption contrast, a quiet 44-point dismiss control and
  hidden-state suppression. Existing store tests cover no loading flash,
  corruption/blocked storage and serialized dismissals across mounted screens.
- **Eight browser scenarios passed**, rendering four actual production hints with the real `Screen`,
  `Section`, primary action and hint persistence hook, plus the actual match
  screen's RSVP placement. Light/dark at 393 x 852 and 1366 x 900: visible TIP
  and bulb, no horizontal clipping, touch targets, touch/keyboard dismissal,
  independent remaining hints and dismissal surviving reload.
- Both themes also passed four-hint checks at **200% browser zoom** without
  horizontal clipping. The heading can wrap the dismiss button onto its own row
  at unusually narrow widths instead of squeezing long titles. This is browser
  zoom coverage, not native Dynamic Type validation.

Renders:

- Four hints beside ordinary content and a primary action:
  [phone light](assets/hint-style/gallery-393-light.png),
  [phone dark](assets/hint-style/gallery-393-dark.png),
  [laptop light](assets/hint-style/gallery-1366-light.png),
  [laptop dark](assets/hint-style/gallery-1366-dark.png).
- Actual match screen, RSVP hint:
  [phone light](assets/hint-style/match-393-light.png),
  [phone dark](assets/hint-style/match-393-dark.png),
  [laptop light](assets/hint-style/match-1366-light.png),
  [laptop dark](assets/hint-style/match-1366-dark.png).

## Limits and handoff

Browser evidence uses React Native Web with fixture match/API/router/theme and
native-module adapters. The four-hint page is a comparison gallery of production
components, not a new app screen; actual match composition is checked separately.
The bulb's browser fixture uses an SVG adapter for the existing native symbol.
The production symbol API and assets are unchanged. The existing persistence
hook and localStorage implementation run unmocked. Local runners are the author
workspace's sibling `hint-preview/check.cjs` and `hint-preview/zoom.cjs`.

No physical iOS/Android test, native screen-reader validation, production data
write, schema change, deployment, EAS update, main push or PR-state change.
No server or database code changed; database suites were not run for this
presentation-only card. Other in-progress branches were not cherry-picked.

Next owner: Claude OG. Reasoning: medium. Review the shared treatment and render
evidence, then run the combined-tree gate. Owner approval and native validation
remain required before publication/release.
