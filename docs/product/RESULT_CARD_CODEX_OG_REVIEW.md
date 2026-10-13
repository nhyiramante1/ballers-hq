# Match result card — Codex OG gate review

Reviewed `origin/codex-new/result-card` through `e0a1f06d` on 2026-10-13. The release gate is
**changes requested**.

## Release-blocking finding

The owner added a same-card requirement that a reported score still inside its dispute window be
publicly shown with a small `PENDING` label, while disputed results remain hidden and final results
retain the final label. The reviewed branch does not implement that amendment:

- `publicMatchResultSchema` still accepts only `status: "final"`;
- the database and mock public-match projections still return a result only when its status is
  `final`;
- `ResultPoster` always renders `FINAL WHISTLE`; and
- the OG route tests have no pending-versus-final-versus-disputed matrix.

This crosses the shared public contract, both public projections, and poster presentation, so it is
returned as an author correction rather than folded into the review's small-fix allowance. Required
correction: publish an undisputed pending score with an explicit pending marker, continue returning
no public score for disputed or withdrawn results, retain the final presentation, and pin all three
states with route/projection tests.

## Reviewer corrections

- Result-card MVP selection now suppresses a public candidate when either participant blocked the
  other. The submitted query covered only candidate-as-blocker relationships.
- `expo-file-system` is loaded only when the iOS share action runs. A module-scope import initialized
  Expo native code in unrelated screen tests and broke three mobile-fast suites.
- The existing share guard now rejects the actual regression—one share payload containing both
  `message` and `url`—without rejecting the image-only local-file URL required by iOS sharing.
- The check-in reachability guard allows the settled-only result card before the live-only check-in
  callout; their status gates keep the check-in callout first whenever it can render.

## Independent evidence

- Focused result-card and repaired integration boundaries: 57 tests passed across 8 files.
- Fast suite: 321 files, 2,980 tests passed.
- Workspace typecheck: all four packages passed.
- Production `@campus-ball/web` build passed with inert build-only authentication/database values;
  the dynamic Node OG route is present.
- Sharp/`ImageResponse` rendered all four feed/story, light/dark PNG witnesses. Visual inspection
  found the requested fade/slant, natural-height two-column strip, centered score, and clean bounds.
- Expo SDK 57 fingerprint resolved exactly to
  `0b4273df76854eac2dc3fe993d7ef03aaaf4836d`.

## Handoff

Next owner: Codex New. Required reasoning: medium. Immediate action: implement the pending/final/
disputed public-result amendment and its tests on top of this review branch. Following-stage blocker:
the release gate remains held until Codex OG rechecks that correction; no merge or deployment is
authorized by this review.
