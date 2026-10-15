Status: submitted for Claude OG review

# #236: make rating obvious

Author: Codex Third. Branch: `codex-third/rate-obvious`, from the assigned
`feature/matchday` commit `3ef76755`.

## Change

- A viewer who can rate and has not rated sees the existing rating section, primary
  button and private RatingProgress first, immediately before Share the result.
  The same order applies to the main column on wide web. Once rated, the section
  returns to its existing position below the lineup. Both hasRatedTeammates and
  ratingsGiven are respected, including older payloads without the summary flag.
- The public page's existing app link says "Rate your teammates" during the open
  completed-match window and states the deadline in the squad's timezone. Its
  destination is unchanged. No em dash was added.
- The public contract previously omitted the deadline. The additive optional
  `ratingsOpenUntil` field carries only that timestamp, or null outside the open
  window. The server checks its real ratingsRevealAt and derived status; early
  reveal, expiry and cancellation cannot advertise an open window on a fresh read.
  The mock projects the same field from its scheduled deadline and reveal state.
- Rating permission, submission, Home, share behavior and reveal behavior are unchanged.

## Validation

- Focused composed-screen, public view, contract/mock and real-database public-read
  run: 4 files, 55 tests passed. Includes phone/wide ordering, rated and ineligible
  viewers, no duplicate rating section, deadline/timezone copy, unchanged app link,
  old payload compatibility, early reveal, expiry and upcoming-match exclusion.
- Full fast gate with four workers: 343 files, 3,117 tests passed, 90.68 seconds.
- Shared, mobile and web TypeScript checks passed; Next route types generated first.
- `git diff --check` passed. No schema migration; no whole-database or concurrency run.
- The first focused attempt found one new test mutating the seed after createMockApi
  cloned it. Recreating the mock for the changed seed corrected that witness; the
  final full focused run passed all 55 tests. An unrestricted-worker fast attempt
  was interrupted and rerun successfully with four workers.

## Real browser renders

Chrome through Playwright, local Next and Expo servers, fictional review fixtures.
Phone: 390 x 844. Laptop: 1440 x 1000. All four screenshots were visually inspected.

- [Phone match](assets/rate-obvious/phone-match.png)
- [Laptop match](assets/rate-obvious/laptop-match.png)
- [Phone public page](assets/rate-obvious/phone-public.png)
- [Laptop public page](assets/rate-obvious/laptop-public.png)

The real Expo app was opened through Browse the demo app, Start playing and its
finished Riverside FC vs Northgate Athletic match. At each width the script
verified the rating button was within the viewport and above Share the result,
checked both RatingProgress lines, then clicked the button and reached `/rate/`.
Both walks recorded zero page errors.

The public view was rendered through the real Next layout and CSS on a temporary
local `/rate-preview` page, calling createMockApi(createReviewFixtureState(new Date()))
for `review-squad-completed` and passing that public payload to PublicMatchView.
The page was removed after capture. This exercises the actual public component and
responsive styles with fixture data, not the production `/m/` database connection.
The real getPublicMatch database projection is covered by the focused PGlite test.

Limitations: the fictional match has no production result-poster image, so the share
panel's image area is empty in the app captures. That existing panel is untouched.
Existing development warnings include unsupported web notification listeners,
deprecated RN web style props, an animation fallback, unavailable dev update checks
and a React Native DevTools install error. No production session, push delivery,
native device, deployed page or live database was exercised.

Local dependency setup could not create Windows workspace links. Dependencies were
installed into this worktree, workspace packages copied into ignored node_modules,
and their import-free config exports stripped to JavaScript only inside those
ignored copies for Expo's Node config loader. No dependency or lockfile changes
are included. Local preview servers were stopped after capture.

Next owner: Claude OG, medium reasoning. Review this branch and screenshots before
integration. Main push, deployment and publication require the owner's separate go.
