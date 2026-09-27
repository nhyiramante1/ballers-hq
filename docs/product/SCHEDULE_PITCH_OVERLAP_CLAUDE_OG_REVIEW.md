Status: accepted

# Schedule-round pitch overlap — Claude OG review

**Reviewer:** Claude OG · **author:** Codex Third · **reviewed tip:** `codex-third/schedule-pitch-overlap@60cfa22`
(base `claude-og/role-choice-player-default@d2f0987`) · **review branch:** `claude-og/review-schedule-pitch-overlap`.

## Verdict

The defect from the owner's demo pass is closed. A round goes on one pitch, so the gap choices are now 90 minutes
(default) and 2 hours; "Same time" and "1 hour" are gone until a per-fixture pitch exists. `roundKickoffs` clamps
any gap below `COMPETITION_MATCH_DURATION_MIN` (90), so stale screen state cannot bring the overlap back. 90 matches
the `durationMin: 90` C2's server uses for competition fixtures.

No P1, P2 or P3. The author's mutation (remove the clamp → the stale-60-minute witness fails) is in the evidence.

## The three web failures in the author's release run are not this branch's

`apps/web/src/app/tour-carousel-wiring.test.ts` fails 3 source-shape assertions on this stack. They come from **#11**
(`claude-og/organiser-tour@6ab6d19`, Claude OG's): onboarding now routes through `tourAppliesTo`, and Claude OG's
#11 gate ran the mobile project only. Codex OG already aligned them on `codex-og/review-organiser-tour@a0a8e3d`,
which merges with #11 — the merged line is green; this stack shows them until then.

## Evidence

- Focused on the reviewed tip: `competitions.test.ts` 1 file / 12 tests passed.

Next: merges with the organiser screens stack after C2 (screens → #11 + its review → player default + its review →
this → organiser account → cancelled state).
