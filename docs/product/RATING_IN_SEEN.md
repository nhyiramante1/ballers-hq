# #290 — Home reveal seen state

Branch: `codex-new/rating-in-seen`, from `origin/main` at `08e9979c`.
Reviewer: Claude OG, medium reasoning. Feature branch only; no merge or publication.

## Behaviour

The owner's correction on the board takes precedence over the original "gone" wording: a seen
"Your rating is in" notice moves below the current match **and the entire Latest played card**,
directly above Recent. It remains accessible, rather than disappearing immediately.

- Above the current match: open check-in calls, then the latest-played match's **unrated** #285 card.
  On desktop these remain in the existing right-hand action rail.
- An unseen reveal is below the current match and above Latest played. No reveal, seen or unseen,
  occupies the top action area: that honours the explicit "only check-in and unrated" restriction.
- Tapping See ratings/See the podium marks that viewer/match seen before navigation. Opening an
  available reveal block on the focused match route does the same (including direct links).
- A newer, non-cancelled/non-draft/played match reaching kickoff also removes the older reveal's
  prominence: it goes to the same lower location, even if unseen. This is presentation state,
  not a false claim that the viewer opened it. Home's existing focus/30-second clock drives it.
- Previously rated cards, including "Rate new players", stay with Latest played. The promoted
  unrated card is suppressed in the result banner, so there is still exactly one rating card.
- The pre-existing 48-hour reveal-notice expiry remains. Latest-played artwork and the match's
  reveal block remain available after the notice expires.

## Persistence choice

Device-local, **keyed by both viewer ID and match ID**, not a server endpoint. Native uses the
existing SecureStore adapter; web uses localStorage. Each key holds just `1`, avoiding a growing
SecureStore array. IDs are encoded to SecureStore-safe, unambiguous key components.

The shared external store updates mounted Home immediately. An initial storage read cannot
overwrite a concurrent tap. Loading does not flash the old top placement; switching accounts
cannot inherit another viewer's seen state. Blocked storage keeps state for the session, but a
restart/device change/reinstall can announce again. No API contract, migration, dependency or
native configuration change is needed.

## Verification

- Focused persistence, reveal-open and Home ordering tests: 5 files / 49 tests passed.
- Final all-fast gate: 407 files / 3,615 tests passed (packages, mobile and web; exit 0).
- All four workspace typechecks passed; mobile checked again after the last test additions.
- Collection parity: 463 files.
- The first all-fast run found one stale source-wiring assertion in the web test project: it
  expected the exact pre-#290 HomeResultBanner tag without the new duplicate-suppression prop.
  Updated the exact tag expectation while retaining the one-card/full-width/current-first checks.
- Actual Home and Match screens rendered through React Native Web, not a rebuilt mock UI:
  20 scenarios, widths 393×852 and 1366×900, light and dark, seen/unseen/newer-kickoff/unrated/rated.
  Assertions cover relative placement, single-card rendering, See ratings navigation, reload
  persistence and direct opening of the real Match reveal block. No browser page errors.
- Four additional already-seen/live-match renders capture both the top and the lowered notice.

Local runner: sibling `reveal-preview/serve.mjs` (port 8143), `check.cjs`, based on the earlier
rating/hint render harnesses. Actual screen/components, seen hook and localStorage run unchanged;
fixture adapters supply API/account/theme/router and unused native boundaries. The match-result
remote-image adapter is a labelled fixture placeholder; Home's result artwork is the real component.
The runner's original desktop assertion assumed a left-hand rail; corrected to the existing
right-hand rail, then all 20 scenarios passed. No production layout change was needed.

These checks are **not** authenticated backend or physical iOS/Android validation. The reviewer
should check device SecureStore persistence and focus/back navigation before owner publication.
No EAS update, deployment, database write or main push was performed.

## Render evidence

Live match, already-seen previous reveal: top of Home has check-in, not the old reveal.

![Phone, light, top](rating-in-seen/home-seen-393-light-top.png)
![Phone, dark, top](rating-in-seen/home-seen-393-dark-top.png)

Same scenario lower down: Latest played → Your rating is in → Recent.

![Phone, light, lower](rating-in-seen/home-seen-393-light.png)
![Phone, dark, lower](rating-in-seen/home-seen-393-dark.png)
![Laptop, light, lower](rating-in-seen/home-seen-1366-light.png)
![Laptop, dark, lower](rating-in-seen/home-seen-1366-dark.png)

Unrated match: the one #285 card is promoted beside the current match, below check-in.

![Laptop, light, unrated](rating-in-seen/home-unrated-1366-light.png)
![Laptop, dark, unrated](rating-in-seen/home-unrated-1366-dark.png)

Next owner: Claude OG · medium · review branch and device persistence/focus behaviour.
Following stage: owner approval and native validation before publication.
