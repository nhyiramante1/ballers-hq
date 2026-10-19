# #285 — one rating card

Author: Codex New. Branch: `codex-new/one-rating-card`.
Base: main `6b36e042`. Reviewer: Claude OG, medium reasoning.

## What changed

`MatchRatingCard` is the only open-window rating card on Home and the match
screen. It sits above the poster. Home renders it inside the existing
latest-played banner, never as a separate prompt for an older match. The match
screen no longer moves the card down the page after submission. The old
`RatedByProgress` card is removed; its progress copy lives in the shared card.

- Not rated: names the match and offers **Rate players**.
- Rated: green accent border, **You have rated**, received-rating progress, and
  **Change ratings**, even if an older response has no received-rating count.
- Rated with new candidates: **N new player(s) to rate** and **Rate new players**.
- All three buttons open `/rate/{matchId}`. The server's open-window capability
  controls availability; closed, not-played and attendance-unrecorded matches
  do not show the card. Existing post-reveal notices are unchanged.

Explicit match titles take precedence, with the existing shared match-title
formatter as fallback. Ratings and arrival writes otherwise keep their existing
authorization and eligibility rules.

## Additive viewer field

`viewer.newPlayersToRate?: number` is returned on detail and Home summaries.
Older clients ignore it; new clients treat absence as zero.

The server scopes submission events and rating rows to this viewer. The latest
`rating.submitted` event is the submission time, including edits; legacy rows
without events fall back to their latest rating-row creation time. The write now
records the event with the same authoritative decision clock as submission.

Only currently eligible, account-backed, still-unrated candidates count, and
only if their roster row was created or they became present **strictly after**
the viewer's last submission. Arrival time uses `checkedInAt`, or the vouch
timestamp for legacy vouch records. Thus a pre-existing row vouched present after
rating is new, while a present player deliberately skipped is not. Already-rated
players, unavailable candidates and viewers who have never submitted count zero.
No other person's submission time, identities or scores are exposed.

Closed historical matches do not fetch the new submission-event history. No
schema change or migration is needed. The shared mock tracks private submission
times and uses the same counting function for its viewer projection.

## Verification

Final results:

- Fast suite: **396 files / 3,507 tests passed** with `--maxWorkers=2
  --testTimeout=20000`. A loaded parallel run hit the existing five-second
  deadlines in unrelated lateness/env tests; this rerun kept their assertions
  unchanged and adjusted only execution concurrency/time budget.
- All four workspace typechecks passed. Collection parity: **450 files**.
- Rating and attendance database suites: **2 files / 67 tests passed**; the
  two new timestamp cases also passed after the closed-history query optimization.
- **24 browser scenarios passed**, covering both themes, both screens, all
  three states and both viewport sizes. No page errors in those runs.

Added coverage includes:

- Real database: host-added new member, pre-existing row newly vouched present,
  existing present-but-skipped players, viewer isolation, summary/detail parity,
  clearing the count after rating the newcomer, and edits advancing submission
  time instead of retaining the original row creation time.
- Shared rule: strict time boundary, unavailable/already-rated candidates,
  absent previous submission and duplicate roster records.
- Mock write/read: rate, advance time, vouch, Home/detail count and rate again.
- Real screen composition: one card above the poster for rated and unrated
  viewers, no old prompt, only latest-played on Home (including an older open
  match with a newer closed one), and matching button destinations.
- Browser: actual Home and match screens at **393 x 852** and **1366 x 900**, in
  not-rated, rated and new-player states. Each checks exactly one card, match
  identity, above-poster placement, correct action label and `/rate/{id}` route.
  Both light and dark themes are exercised. Screenshots were visually inspected.

Representative renders (Home dark; match light):

| State | Home phone | Home laptop | Match phone | Match laptop |
| --- | --- | --- | --- | --- |
| Not rated | [Phone](assets/one-rating-card/home-unrated-393.png) | [Laptop](assets/one-rating-card/home-unrated-1366.png) | [Phone](assets/one-rating-card/match-unrated-393.png) | [Laptop](assets/one-rating-card/match-unrated-1366.png) |
| Rated | [Phone](assets/one-rating-card/home-rated-393.png) | [Laptop](assets/one-rating-card/home-rated-1366.png) | [Phone](assets/one-rating-card/match-rated-393.png) | [Laptop](assets/one-rating-card/match-rated-1366.png) |
| New player | [Phone](assets/one-rating-card/home-new-393.png) | [Laptop](assets/one-rating-card/home-new-1366.png) | [Phone](assets/one-rating-card/match-new-393.png) | [Laptop](assets/one-rating-card/match-new-1366.png) |

## Limits and handoff

Browser renders use real screen/layout/card components with fixture match,
transport, router, theme and native-module boundaries. Home's artwork is real;
the match screen's remote poster image is explicitly a fixture placeholder.
Browser checks verify route dispatch, not authenticated submission. The separate
database tests exercise persisted additions, vouches and rating writes. Local
runner: sibling `rating-card-preview/check.cjs`; `FLIP_THEME=1` swaps themes.

No physical iOS/Android device check, production authentication, production data
write, migration, main push, deployment, EAS update or PR-state change. No other
in-progress feature branch was cherry-picked. Review overlaps in match/Home
composition and the match viewer projection when combining other seats' work.

Next owner: Claude OG. Reasoning: medium. Review this branch and run the combined
tree's release gate. Owner approval is required before main publication,
deployment or EAS; native phone validation remains a release-stage check.
