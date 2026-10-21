# Team of the Game (#317)

Branch: `codex-new/team-of-the-game`, built directly on #322 `75baa021` and the #316 day-ranking contract. Client-only presentation; no new endpoint, contract or database migration.

## Selection and privacy

`teamOfTheGame` is a pure view-model function. It requires a completed/settled match with attendance and a persisted reveal timestamp in the past. Missing, future or invalid reveal markers, older-server ranking omissions and fewer than two ranked players produce no section.

The team contains `ceil(ratedCount / 2)` players. Only ranked rows with a corresponding visible match player count; unranked players never enter the denominator or selection. The server's rank orders selection, including players whose scores are redacted. Equal ranks use display name, then match-player id for a stable final tie-break. The input ranking and roster are not mutated.

Each selected player's score comes only from their day-ranking row, never their cumulative player rating. `hidden: true` removes the score entirely, even when the viewer can see their own score elsewhere. There is no inferred private score, placeholder number or numeric accessibility label for a hidden score. The player's name and shirt remain visible.

## Formation and screen placement

Played `lineupSlot.position` wins, followed by the first preferred position. A player with neither fills an outfield gap in the shared size-aware `lineupSlots` template; the function does not invent a goalkeeper. Known roles are never changed just to force a stock formation. Actual selected roles determine the formation's positional lines, with crowded lines split into bands of at most three so all eleven selected players can fit on a phone.

The component reuses `FlatPitchSurface`, `LineupMarkerContent` and `PlayerJersey`, including the actual bundled shirt artwork and each player's original team colour/number. The shared marker gained optional day-score and played-position overrides; existing lineup callers keep their cumulative-rating/preferred-position defaults. No alternative shirt drawing was added.

On the real match screen the section sits after the lineup and received-rating/MVP areas, before Recap. The podium and collapsible ranking remain above it. Composed-screen render tests assert this order in phone and wide modes and prove that the same supplied ranking is hidden until actual reveal.

## Real-build screenshots

These are compiled React Native Web components in Chromium, not recreated HTML or physical-device screenshots. Synthetic match fixtures exercise 14 rated players (seven selected) and four rated players (two selected), with an extra unranked player excluded. Theo's score is hidden, but he still makes the team by rank. His played DEF position wins over his FWD preference. The other numbers are day scores, not the deliberately different cumulative rating of 51.

| Team | Phone light, 393 px | Phone dark, 393 px | Wide light, 1280 px | Wide dark, 1280 px |
| --- | --- | --- | --- | --- |
| Seven | [Capture](assets/team-of-the-game/team-7-393-light.png) | [Capture](assets/team-of-the-game/team-7-393-dark.png) | [Capture](assets/team-of-the-game/team-7-1280-light.png) | [Capture](assets/team-of-the-game/team-7-1280-dark.png) |
| Two | [Capture](assets/team-of-the-game/team-2-393-light.png) | [Capture](assets/team-of-the-game/team-2-393-dark.png) | [Capture](assets/team-of-the-game/team-2-1280-light.png) | [Capture](assets/team-of-the-game/team-2-1280-dark.png) |

Additional [phone light](assets/team-of-the-game/match-393-light.png), [phone dark](assets/team-of-the-game/match-393-dark.png), [wide light](assets/team-of-the-game/match-1280-light.png) and [wide dark](assets/team-of-the-game/match-1280-dark.png) captures show a local composition of the real `MatchRevealBlock` followed by `TeamOfTheGame`. This local composition omits the match screen's intervening lineup/controls; production placement is covered by the composed-screen tests, not claimed from these captures. The podium image is the original #316 server-rendered fixture, not a newly aggregated 14-player podium.

Browser checks passed in all eight size/theme/team combinations: correct selected count, real shirt images decoded, visible day score, hidden score absent from text/accessibility labels, played role retained, no intersecting marker boxes, no markers outside the pitch, no horizontal overflow, and no page/console errors. A separate check supplies the ranking without the reveal marker and sees no team. The seven-player light and two-player dark phone captures were visually inspected.

## Verification and handoff

- Focused checks: 6 files, 72 tests passed, including composed match-screen order in both widths and regressions for existing marker geometry/arrival rendering.
- Final fast suite: 436 files, 3,931 tests passed. The composed-screen suite was also repeated after strengthening its ranking-presence assertion: 15 tests passed.
- Pure selection tests cover every rated size from 2 through 22, odd rounding, ties, hidden viewer/other scores, unranked exclusion, role fallbacks, crowded lines, immutable inputs and reveal/result gates.
- All four workspace typechecks and test-collection parity passed (495 test files).
- Local production iOS bundle export passed. No native dependency/configuration change.

No deployment, EAS update, production database access or physical-device validation. The parent ranking branch's migration 0043 and release still require the owner's normal approval workflow.

Next owner: Claude OG, medium reasoning, review this child branch with its ranking dependencies and run the full gate. Owner approval and physical-device checks are required before release.
