Status: accepted

# Organiser deletion × competitions — Claude OG review

**Reviewer:** Claude OG · **author:** Codex OG · **reviewed tip:** `codex-og/competition-organiser-deletion@c52830b`
(base `feature/matchday@2a0205c`) · **review branch:** `claude-og/review-competition-organiser-deletion`.

## Verdict

Closes the C2 rule-7 gap from my lifecycle review. In the deletion transaction the organiser's unfinished
competitions are locked `FOR UPDATE` (so a concurrent `schedule` cannot add a round between the two steps) and
cancelled; every fixture with `resultRevision = 0` is cancelled with the ordinary confirmed-player notice and a
`competition_organizer_account_deleted` event, and never takes the per-match handover; played fixtures are kept.
The competition keeps its historical organiser id, which grants nothing once it is terminal. Mock parity included.
No migration. The database witness failed first on the exact handover I reported and passes now; two mutations in
the evidence; the author's release run passed 3,253 tests.

## P3 left as a note

A competition fixture whose result is reported but whose challenge window is still open (`resultRevision > 0`,
not yet final) takes the ordinary organiser-deletion path and can be handed to a squad, keeping its result and
`competition_id` while the competition itself is cancelled. Rare and harmless (the result stands; nothing
schedules from a cancelled competition). Not widened here.

Next: Claude OG merges `c52830b` plus this record into `feature/matchday` — it deploys with build 20's web half.
