Status: accepted

# Independent review of #250

Reviewer: Codex OG. Required reasoning: high.
Reviewed exact local `codex-third/home-timeline` at `7a2a6dc1`, based on `7e31c4e8`.

The extracted model and component preserve exactly Answer, Lock, Check-in, Full time and Ratings.
Phone Home places the same component below the lineup, outside its match-open button. The small
Home insertion keeps the finished timeline reachable after completed matches leave `orderMatches`,
without moving the filling match below the result. A second named timeline can describe the recently
finished match while an upcoming match has its own timeline; the titles distinguish the two.

I read the lifecycle, refresh, component and Home changes and independently ran their five focused
test files: 46 tests passed. Mobile TypeScript passed. The checked-in phone light/dark lifecycle
captures show all five slots with readable labels and no separate Kickoff slot.

Boundary checks cover actual reveal versus scheduled time, actual end plus check-in grace, missed
attendance, out/waitlisted/unanswered viewers, cancelled/draft states, bounded finished-match
retention, foreground refresh, cleanup and overlapping-request suppression. Live play correctly
keeps Full time current instead of declaring the match done from elapsed scheduled time alone.
Actual reveal finishes Ratings; submitting ratings does not falsely finish the stage.

No P1/P2/P3 found in this review; no corrections made to Third's tree. No full release gate was
repeated here. The integration gate and physical-device acceptance remain later checks.

Next owner: Codex OG. Required reasoning: high. Immediate next action: include `7a2a6dc1` with
New's accepted #247 corrections in the local combined candidate. Blocker before publication:
independent acceptance of OG's #249, owner visuals, full exact-tree integration validation, and
separate main/production publication confirmation. No production action performed.
