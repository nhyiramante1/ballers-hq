# Rated-match tidy-up (#301)

Branch: `codex-new/rated-match-tidy`, based on `origin/main` at `49823f43`.
Next reviewer: Claude OG, medium reasoning.

## Decisions

- A walk-in commitment or post-kickoff RSVP is not arrival evidence. Show "Joined on the day" only after check-in or attendance `present`/`late`. Explicit `no_show` wins over stale check-in. Before arrival, show no walk-in label. Keep the factual "Added after full time" label.
- The shared lateness summary also requires recorded arrival (`minutesLate`, including zero) before describing a walk-in as having joined. Preserve penalty exemptions, audit reasons, scoring, and stored data. Attendance without an arrival timestamp can label the roster but cannot produce a timed rating summary.
- Remove only the actionless pending "Your ratings" section on Match. Keep the rating action card, reveal, insufficient-ratings explanation, and other rating actions. The web Match screen has no corresponding pending hidden-ratings note.
- Home artwork shows the title once, with a numeric reported score when available. Missing/disputed scores do not get a made-up score or fallback slogan. Pending reported scores retain their pending marker. Preserve squad-versus-squad identities; avoid repeating the title when it falls back to the home squad's name. Remove the legacy slogan from the development preview too.
- Web has no equivalent Home artwork/slogan to change; shared arrival and rating summaries cover web rows and posters.

## Caller audit

`arrivalLabel`: mobile AttendanceRow and RosterRow (`fairArrivalLabel` alias); web AuthedMatchView review and roster rows. Full player objects carry attendance into the shared gate.

`latenessSummary`: mobile ratings-received screen, PersonalRatingCard, HomeRevealNotice; web AuthedMatchView, ResultPoster, PodiumPoster. All inherit the shared guard. Commitment classification, attendance exemptions, rating penalty reasons, and guest-approval check-in behavior remain unchanged. Rate-screen saved-status explanation remains: it explains the actual rating workflow rather than duplicating an actionless finished-Match section.

## Verification

- Focused tests: 7 files, 72 tests passed, covering shared arrival/rating summaries, mobile recap/Match/artwork, and web recap rows.
- Full fast suite: 414 files, 3,693 tests passed.
- Collection parity: 472 files passed.
- Shared, server, mobile, and web typechecks passed.
- Actual mobile Match and Home screen components rendered through a local React Native Web fixture harness at 393 x 852. All 12 combinations passed: two screens, two themes, scored/no-score/disputed results. Assertions cover title once and score gating on Home, absent/no-arrival labeling, checked-in walk-in labeling, absence of hidden-ratings section, and preserved Change ratings action. Browser errors: none.
- Visually inspected scored Home, no-score Home, Match top, and recap frames. Representative images below.

Screenshots use deterministic fixture data, local time, and mocked routing/native boundaries. Match's remote share-poster image is a labeled placeholder, not a production poster-render test. Home artwork and recap are actual components. No production data access, database mutation, deployment, OTA, native build, physical-device test, or live web browser test was performed. Browser fixture tests do not establish native parity; validate on-device before publication.

## Evidence

![Home scored light](rated-match-tidy/home-score-light.png)
![Home scored dark](rated-match-tidy/home-score-dark.png)
![Home without score light](rated-match-tidy/home-no-score-light.png)
![Home without score dark](rated-match-tidy/home-no-score-dark.png)
![Finished Match light](rated-match-tidy/match-score-light.png)
![Finished Match dark](rated-match-tidy/match-score-dark.png)
![Recap light](rated-match-tidy/recap-score-light.png)
![Recap dark](rated-match-tidy/recap-score-dark.png)

Handoff: Claude OG reviews the branch at medium reasoning. Owner approval and native validation are required before publishing; this branch does not deploy or change native configuration.
