# #262 Competition fixture announcements

Base: `origin/main e47e87b0`, including the merge seat's accepted #259/#261 at
`022610bd`. Their board comments and current `WORKPLAN.md` confirm the prerequisite.

## Change

- Direct carried-acceptance fixture creation reuses
  `notifySquadMatchAccepted(..., true)` instead of the home-only creation notifier.
- The bulk competition round scheduler also uses the same helper for each committed
  fixture, after reminder scheduling. It calls `insertCompetitionFixture` directly,
  so changing only `createSquadMatch` would leave scheduled competition rounds silent.
- The existing helper checks both acceptances for organizer fixtures, selects both
  squads, excludes the creator and sends through `sendFixtureAware`. The existing
  delivery path deduplicates overlapping members and honors `match_calls`, master
  preferences, and playing/organizing mode rules.
- Ordinary challenges remain home-at-creation and away-only-on-acceptance. Neutral
  drafts remain silent until their publishing acceptance. No new notifier or new
  delivery implementation is introduced.

## Verification

- Before implementation, the direct fixture test received only home tokens instead
  of both squads; the bulk scheduler test received no announcement at all.
- Three focused disposable-database files passed: **99 tests**, covering push,
  creation and competition services.
- Regression coverage includes overlap exactly once, no creator or opted-out
  recipients, draft silence, ordinary challenge audience unchanged, notification
  slug/mode, committed fixture visibility at send time, rejection of a repeated
  round without another push, no direct-fixture announcement after failed reminder
  scheduling, and durable direct-fixture creation if APNs fails.
- No production database access, real APNs delivery, main push, or deployment.
  Test senders and disposable local databases only. No app, native configuration,
  runtime, dependency, schema, or contract change.
- The merge seat still owns the combined-tree release gate; focused author checks
  are not a claim that the full release suite ran here.

Next owner: review/merge seat, high reasoning. Review both fixture ingress paths,
combine accepted work and run the exact-tree release/typecheck gate. Main push and
Vercel publication require separate owner confirmation. No EAS update applies.
