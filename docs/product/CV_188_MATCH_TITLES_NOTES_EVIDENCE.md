Status: blocked — merge seat must assign the migration number and generate the migration/snapshot for the new match title and moderation match-target columns.

# CV-188 — match titles and notes moderation

## Implemented boundary

- Added an optional 60-character match title through create, controller edit, summaries/details, mock/HTTP parity, cards, and the mobile match screen.
- The shared structural naming rule uses the custom title only for ordinary matches. A two-squad match remains `Home vs Away`; this is mutation-pinned in the shared test.
- Both accepted squad chairs inherit the existing `canManageMatch` authority for detail edits. Reporting is reachable from every authenticated match screen, independent of chair side.
- Title and notes use one shared free-text detector in server and mock. It retains direct, leetspeak, accent, and within-token separator detection without compacting whole sentences across word boundaries.
- Added `match` as a moderation-report target, including server-validated existence, a server-composed evidence label, open-report idempotence, and a one-target database constraint.
- Preserved Build-18 report parsing by keeping `moderationReportSchema` on its shipped `user | squad` enum and adding the Build-19 response schema separately.

## Evidence

- Direct TypeScript checks: shared, database, web (including `next typegen`), and mobile — clean.
- Non-database projects: 215 files / 2,238 tests passed.
- Focused contract/moderation/mock/Build-18 set: 6 files / 97 tests passed.
- Build-18 wire guard first failed on the widened response enum; the new additive Build-19 schema makes the frozen guard pass without weakening its baseline.
- Database tests are written for create/edit moderation, real-sentence false positives, rejected profanity, match-label capture, match-target idempotence, and the stored one-target shape.

## Remaining merge-seat step

The working protocol forbids this seat from choosing a migration number or hand-editing migrations/snapshots. Until the merge seat assigns that number and generates the migration from this schema, the database tests and the required full release gate cannot run: the current migration catalogue has no `matches.title` or `moderation_reports.target_match_id` columns.

Next owner: merge seat / Claude OG · Required reasoning: medium · Immediate action: assign the CV-188 migration number and return the generated migration/snapshot to this branch · Blocker: database verification, both-chair runtime evidence, full release gate, and review submission wait on that migration.
