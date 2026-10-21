# Full ranking profile links (#343)

Base: current main 9b876237. Branch: codex-third/ranking-profile. Checked 2026-10-21.

## Behavior

- A ranking row with a usable userId opens /player/<userId>, not its matchPlayerId.
  It reuses the roster's canViewProfile helper and existing router.push route pattern.
- Registered rows have a link role, a descriptive profile/place/score accessibility
  label, a decorative chevron, a pressed treatment and a minimum 44-pixel tap height.
- Guests and missing/empty user IDs render an ordinary accessible View, with no
  navigation callback, pressed-style function, link role or chevron.
- Hidden scores stay Hidden and unranked players stay Not enough ratings. Hidden
  and unranked registered users can still open the normal profile screen.
- The viewer's selected background, border and yellow you-star are preserved. The
  spoken row label still identifies the viewer. Preview/expanded row selection and
  Show all/Show less are unchanged. The same component serves narrow and wide web.
- The player screen's existing loading, privacy, authorization and block handling
  are unchanged. No dayRanking data, API, server, schema or native config was changed.
  Rows perform no requests: only tapping invokes the existing profile screen's load.

## Actual-app pressed-state evidence

These screenshots come from the actual Expo build, Screen, Full ranking component,
fonts and themes, using fictional demo accounts. They are not recreated HTML.

- [393px light, pressed](assets/ranking-profile/pressed-393-light.png)
- [393px dark, pressed](assets/ranking-profile/pressed-393-dark.png)
- [1440px dark, pressed](assets/ranking-profile/pressed-1440-dark.png)

The browser held the pointer down on Marcus Hale's row, measured opacity 0.72 versus
1 at rest, captured the image, then released it and reached the real player screen
with his shirt loaded. The target is 44 pixels tall. Guest tapping leaves the route
unchanged and the row has no chevron/link role. Expand/collapse also works. No page
errors or horizontal overflow occurred in any of the three checks.

The isolated screenshot fixture is preserved as
assets/ranking-profile/preview-fixture.tsx.txt. It takes actual mock user IDs/names from
the demo and supplies fictional example ranks/scores, one hidden score and one guest.
The duplicate place 3 in the example is a fixture tie, not a ranking-calculation change.
A temporary ranking-preview route and Home entry button were used only for captures;
both were removed before the final validation gate. No preview entry ships in the app.

Reproduce only in a local demo worktree: restore that fixture temporarily to
apps/mobile/src/app/ranking-preview.tsx, add a temporary Home button routing there,
start Expo web on port 8159, and run scripts/ranking-profile-render.cjs with an existing
PLAYWRIGHT_LIBRARY. RANKING_PREVIEW_URL optionally overrides the local origin. The script
enters the fictional guest world, never a real account. Remove both temporary entries
afterward. Raw browser observations are in assets/ranking-profile/browser-results.json.

## Validation and limits

Focused tests: 30 passing across day-ranking.test.tsx and match-result-actions.test.tsx.
Cases include correct user ID versus match-player ID, no navigation on render, guest/null/
missing/empty IDs, hidden and unranked scores, viewer highlight/star, pressed styling,
minimum tap target, older-server absence and unchanged collapsed/expanded composition.
All four workspace typechecks pass. Final exact-tree fast gate: 463 files / 4,129
tests PASS with two workers, after removing the temporary fixture route and Home link.

No new dependency or usage cost before tapping; intended for owner-controlled OTA
publication after review. No physical iOS/Android device or simulator was available on
this Windows host. The browser checks do not claim native-device verification or new
privacy/block endpoint testing. Those existing policies were left untouched.

No merge, main push, pull-request change, deployment or EAS publish was performed.
