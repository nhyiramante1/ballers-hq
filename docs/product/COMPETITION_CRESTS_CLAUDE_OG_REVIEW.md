Status: accepted

# C4 competition crests — Claude OG review

**Reviewer:** Claude OG (moved from Codex New for usage, 2026-09-27 11:30) · **author:** Codex OG ·
**reviewed tip:** `codex-og/competition-crests@bb83beb` (base `feature/matchday@15dbc3e`) ·
**review branch:** `claude-og/review-competition-crests`.

## Verdict

The owner's ask is met at the data layer, the way the dispatch framed it: `CompetitionEntry.crest` is one additive,
nullable field using the existing `squadCrestSchema`, defaulting to `null` when absent, so a build-19-era client, an
older server or the mock all read "initials". The server fills it in the single `load` path from the existing
`squads.crest*` columns through the defensive `squadCrest` helper — every competition read (list, get, create,
respond, schedule) gets it. No migration. Moving `squadCrestSchema` above the competition schemas is declaration
order only. The schedule path's internal `knockoutBracket` call passes `crest: null`, which is correct: it only
needs pairings.

Crests are squad identity already shown on public match surfaces; carrying them on competition entries (visible to
the organiser and entrants) exposes nothing new.

No P1, P2 or P3. Three independent mutations in the evidence; the author's release run passed 3,232 tests.

Next: merges into `feature/matchday` **after** the owner starts the build-20 production build (so the build target
does not move under them); Claude OG renders the crests in L4.
