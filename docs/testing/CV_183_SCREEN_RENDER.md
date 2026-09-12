# CV-183 mobile screen rendering

CV-183 adds a server-rendered mobile screen seam to `mobile-fast`. It uses the installed
`react-dom/server` and `react-native-web`; there is no DOM environment or new dependency. The
safe-area substitute supplies zero insets, so the resulting markup is evidence for composition
and copy only, never native layout or visual appearance.

The first slice replaces four cross-lane source guards with rendered evidence:

- Account mounts blocked-player management.
- A revealed match result renders the entry to Ratings Received.
- The rendered check-in path invokes the skipped-verification rule.
- A player profile mounts safety actions with the resolved block state.

The CV-95 squad-switcher guard shared a file with the check-in guard. It was moved intact to
`squad-switcher-reachable.test.ts`; it is unrelated to the four approved conversions and remains
in the same `web-fast` lane.

## CV-183b inventory

These eight source-reading suites remain out of scope for this slice. Similar names are not a
redundancy decision; each needs its own renderable state and mutation before replacement:

1. `apps/web/src/app/blocked-badge-refreshes-on-focus.test.ts`
2. `apps/web/src/app/tour-carousel-wiring.test.ts`
3. `apps/web/src/app/squad-discovery-is-reachable.test.ts`
4. `apps/web/src/app/squad-creation-sends-timezone.test.ts`
5. `apps/web/src/app/rsvp-and-share-buttons.test.ts`
6. `apps/web/src/app/roster-marks-layout.test.ts`
7. `apps/web/src/app/rating-control-gates-submit.test.ts`
8. `apps/web/src/app/player-profile-jersey.test.ts`

`apps/web/src/app/pitch-backdrop-token.test.ts` also reads mobile source, but guards a shared visual
token rather than screen composition and is not part of CV-183b. The relocated CV-95 switcher
guard is separately recorded above.

## Author evidence

The exact per-screen mutation set made all four render tests fail together: Account without
`BlockedPlayersSection`, the match result without its revealed-ratings action, check-in without
the `checkInVerificationNotice` call, and the player screen without `PlayerSafetyActions`. Replacing
the render helper's returned markup with an empty string also made all four tests fail. Both sets
were restored before the clean run.

The clean focused run passed 2 files / 6 tests. `mobile-fast` passed 60 files / 532 tests in 5.53s;
the pre-change current-main sample passed 59 files / 528 tests in 7.55s. The samples ran in the same
worktree and dependency state but at different cache temperatures, so the result establishes no
observed regression in this run, not a claimed 2.02s speed-up. Exact collection parity passed at
207 files after the intentional replacement of four web source-guard files by one mobile render
suite and the separately preserved CV-95 web guard. Mobile and web scoped typechecks passed.

## Review correction

Codex Third's review correctly found that three deleted guards carried behavior-composition claims
in addition to their headline reachability claims. The render suite now also proves that Account
passes the loaded block row and a working Account-owned unblock callback to its child, that the
revealed Ratings Received screen renders all rater names plus the anonymity disclosure without its
aggregate score, and that the successful check-in state renders the skipped-verification warning.

The claims were attacked separately. Passing an empty block list failed the row assertion; replacing
the unblock callback with a no-op failed the API-call assertion; removing the Ratings Received
teammate section failed the rendered-name assertion; and removing the check-in warning node failed
the rendered-notice assertion. Production sources were restored after every mutation. The corrected
focused run passed 2 files / 8 tests, mobile typecheck passed, and collection parity remained exact at
207 files. The release suite remains the reviewer's responsibility.

## Round 3 assertion inventory

The second review identified five claims that the first correction still did not protect. Account's
successful unblock callback now exposes its state updater and proves it removes exactly the selected
row. Check-in records every seeded-state setter input and proves the verification rule's distinctive
return reaches state, rather than merely being called beside an unrelated value. Ratings Received
records the reveal-helper input and supplies `averageStars` through a throwing getter, so bypassing
the reveal gate or reading the aggregate both fail behaviorally.

Account's mount-time `listUserBlocks` call cannot run under static server rendering. One narrow
`blocked-players-effect-wiring.test.ts` source guard remains for that claim alone, labelled with the
CV-183b effect/DOM seam that can eventually replace it. The match-detail test also captures the
rendered action and invokes it, preserving the deleted guard's exact Ratings Received route target.

Six independent mutations turned red: removing the block load, retaining the unblocked row,
discarding the verification rule's return, bypassing the reveal helper, reading the aggregate score,
and routing the ratings entry elsewhere. The restored focused run passed 3 files / 9 tests; mobile
and web typechecks passed; collection parity is exact at 208 files. No production source remains
changed, and the release suite remains the merger's responsibility.
