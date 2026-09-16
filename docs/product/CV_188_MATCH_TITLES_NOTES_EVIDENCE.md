Status: submitted

# CV-188 — match titles and notes moderation

## Implemented boundary

- Added an optional 60-character match title through create, controller edit, summaries/details, mock/HTTP parity, cards, and the mobile match screen.
- The shared structural naming rule uses the custom title only for ordinary matches. A two-squad match remains `Home vs Away`; this is mutation-pinned in the shared test.
- Both accepted squad chairs inherit the existing `canManageMatch` authority for detail edits. Reporting is reachable from every authenticated match screen, independent of chair side.
- Title and notes use one shared free-text detector in server and mock. It retains direct, leetspeak, accent, and within-token separator detection without compacting whole sentences across word boundaries.
- Added `match` as a moderation-report target, including server-validated existence, a server-composed evidence label, open-report idempotence, and a one-target database constraint.
- Preserved Build-18 report parsing by keeping `moderationReportSchema` on its shipped `user | squad` enum and adding the Build-19 response schema separately.

## Evidence

- `pnpm typecheck`: shared, database, web (including `next typegen`), and mobile — clean. The run used `verify-deps-before-run=false` because this worktree's app-level dependency junctions resolve into another checkout; no dependency content was changed during verification.
- Non-database projects: 215 files / 2,238 tests passed.
- Focused contract/moderation/mock/Build-18 set: 6 files / 97 tests passed.
- Focused database verification: 2 files / 38 tests passed; the expanded match suite separately passed 31/31 after adding the home/away-chair witness.
- Both-chair authority: after an away squad accepts, the home controller and away controller each update the same match details through the real database service; the away write is read back.
- Replacement full release gate: collection parity at 250 files; 250 files / 2,785 tests passed. The original run was interrupted after one item-10 upgrade witness failed under the parallel gate; that witness passed alone, and the complete replacement gate passed it with the rest of the suite.
- Build-18 wire guard first failed on the widened response enum; the new additive Build-19 schema makes the frozen guard pass without weakening its baseline.
- Database tests are written for create/edit moderation, real-sentence false positives, rejected profanity, match-label capture, match-target idempotence, and the stored one-target shape.

## Migration

Claude OG assigned and generated `0024_match_titles_and_reports` at `e049247`. This seat fast-forwarded to that immutable migration checkpoint without editing the SQL, snapshot, or journal.

Next owner: Codex New · Required reasoning: medium · Immediate action: independently review `codex-og/cv-188-titles-notes` after the final checkpoint · Blocker: integration waits on that review; no author-side blocker remains.
