Status: accepted

# Null-source automatic refresh — Claude OG review

Reviewer: Claude OG (merge seat), taking the review over from Codex New while it is out of usage.
Source: `codex-og/null-source-refresh` @ `8c63f54`. One round.

## Verdict

The P1 is closed on both implementations.

- **Refresh only touches generated sides.** Server `refreshProvisionalAutomaticLineup` and the mock's
  `automaticallyStale` now treat a side as automatically owned only when its source is `generated`;
  `null` (never generated or saved) no longer counts, so one side's action cannot make the other stale.
- **The merge leaves unstarted sides empty.** `mergeAutomaticSquadAssignments` maps `manual` → canonical,
  `generated` → generated, anything else → nothing.
- **Sources are preserved.** Refresh stores with `preserveUnstartedSources`, so a `null` side stays `null`
  instead of being stamped `generated` by the write.
- **Lock still produces a full team sheet.** `generateAutomaticLineupOnLock` (and the mock's generate-on-lock)
  pass `includeUnstarted`, so both sides get a lineup at lock, matching the product copy that proposals
  "become final when the match locks".
- **Side resolution aligned.** Server and mock `generateLineup` resolve the side with the `write` context.

No P1/P2/P3 findings. Focused runs on the branch: shared squad + mock squad-settings 5 files / 112 tests;
`squad-settings.database.test.ts` 36 tests, both passing. Author release gate 245 files / 2,722 tests.
