# #389 review of #388: no achievement badges on formations

Codex Third, 2026-10-25. Author: `claude-new/no-lineup-badges` at
`8779d54a`, based on `main` at `54b6452b`.
Review branch: `codex-third/review-388`.

**Accepted. No actionable P1/P2/P3 finding and no implementation fix required.**
The review branch adds only this report and its WORKPLAN handoff.

## Scope and findings

The change removes the achievement import and overlay from `LineupMarkerContent`.
The shirt, viewer star, arrival clock/fade, name, position, rating and form arrow
remain unchanged. The owner's standing rule covers OG/Founding member and
Recruiter achievements; the existing viewer and arrival indicators retain their
separate meanings.

- Match lineups and the lineup editor use `FormationPitch`, which renders this
  shared marker. `AngledFormationPitch` also uses it, including the one-side
  preview selected by `OneSidePitch`. Tour and squad previews inherit the same
  change. Narrow and wide web layouts share these components.
- Team of the Game directly renders the same marker in both flat and angled
  layouts. Its four-player test fixture selects players 0 and 1, the two given
  Recruiter and Founder respectively, so the absence assertions cover selected
  players rather than unused roster entries.
- The server `TeamOfTheGamePoster` has its own shirt/name/position/day-score/form
  renderer. It has no achievement component, badge field, or achievement asset.
  Searches of all server OG renderers found no achievement rendering. No server
  change is needed for this rule.
- `RatingCrest`, `PlayerRow` and `RosterRow` retain their `AchievementBadge`
  placements. The selected-badge helper still honors an explicit selection or
  empty selection and preserves the legacy-server Founder fallback. These files
  are unchanged from the base.

## Validation

- Full mobile regression suite: **208 files / 1,761 tests PASS**, one fork worker
  (123 seconds). Includes flat/angled formations, editor-related screen checks,
  marker labels/arrival behavior, Team of the Game, selected achievements, player
  cards and roster rows.
- Focused server poster/form and roster-layout checks: **3 files / 20 tests PASS**.
- Mobile TypeScript check: **PASS**.
- Regression sensitivity: temporarily restored the base marker, including its
  achievement import and overlay. Both Founder/Recruiter marker cases failed,
  and the composed Team of the Game absence test failed on the rendered
  Recruiter label: **3 expected failures**. The reviewed marker was restored
  byte-for-byte in a finally block.
- Final restored-marker rerun: **2 files / 8 tests PASS**. `git diff --check` PASS.

No native device, gesture session, browser screenshot, production action or OTA
publication was exercised. This is an app-only removal; the review does not
authorize publication.

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: gate the accepted review branch and integrate the app-only change.
Separate owner confirmation is required before a main push or live/OTA release.
