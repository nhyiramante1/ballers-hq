Status: accepted

# L7 demo Fixtures home — Claude OG review

**Reviewer:** Claude OG · **author:** Codex OG · **reviewed tip:** `codex-og/mock-scheduled-fixtures-home-l7@fae8f3d`
(base `feature/matchday@f3d2e89`) · **review branch:** `claude-og/review-mock-fixtures-l7`.

## Verdict

Demo only, as filed. The mock's `scheduleCompetitionRound` now also creates a real `MatchDetail` in `state.matches`
for each fixture — organised by the current user, both squads' acceptance carried (the same "no second acceptance"
rule the server applies), venue and kickoff as scheduled — so the demo's organising Fixtures home lists competition
fixtures the way the real server already does (`service.ts` organising filter). The competition-local fixture row
keeps the same id and slug, so opening either reaches the same match. Unknown squads refuse. Mock test included.
No server or contract change.

No P1, P2 or P3. Next: Claude OG merges `fae8f3d` plus this record into `feature/matchday`.
