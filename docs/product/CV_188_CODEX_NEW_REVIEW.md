Status: accepted with fixes

# CV-188 — Codex New one-round review

Reviewed `origin/codex-og/cv-188-titles-notes` at `e62a757`, including Claude OG's immutable
`0024_match_titles_and_reports` migration checkpoint. The complete title, notes-moderation,
match-reporting, server/mock, mobile, and Build-18 compatibility slice is accepted after the
corrections below. The migration SQL, snapshot, and journal were not edited.

## Findings corrected on the review branch

- **P2 — match reports broke the operator workflow.** Creation and list APIs emitted the additive
  `match` target, but the moderation page and report-status route still parsed responses with the
  frozen Build-18 `user | squad` schema. A match report therefore made the operator queue fail to
  load, and an operator could not resolve or dismiss it. Both consumers now use the additive V19
  response schema, while `moderationReportSchema` remains unchanged for the Build-18 wire guard.
  Route regressions cover listing and resolving a match report.
- **P3 — the operator UI offered an invalid suspension action for a match.** The old fallback sent
  every non-user target to the squad suspension endpoint, so a match report produced a request with
  a match UUID in a squad route. Match reports now expose review, resolve, and dismiss only; user and
  squad suspension behavior is unchanged.
- **P3 — controllers saw notes twice on the match screen.** Notes were rendered in the new editable
  details section and again in the legacy read-only location. The latter now remains only for viewers
  without match-management authority.

## Accepted boundaries

- Ordinary matches may carry an optional, trimmed 60-character title. Squad match presentation
  remains structurally `Home vs Away`; off-app and ordinary presentation continue through the shared
  title helper used by cards, rows, screens, notifications, and report evidence.
- Title and notes writes use the free-text moderation path on create and edit in both the server and
  mock. The real-sentence cases remain accepted while direct, leetspeak, accent, and within-token
  separator cases remain rejected.
- Both accepted squad chairs retain `canManageMatch` authority. The focused database suite proves a
  home-controller write and a subsequent away-controller write through the real service.
- Match reports use a server-composed label, idempotent open-report lookup, and exactly one durable
  target. Build 18 retains its closed response enum; Build 19 uses the additive schema.

## Validation

- Focused non-database review set: **6 files / 51 tests passed**; corrected moderation routes:
  **2 files / 5 tests passed**.
- Focused PGlite paths: **2 files / 38 tests passed**, including both-chair edits, match-label capture,
  idempotence, and the one-target constraint.
- Typechecks: shared, database, web (including Next type generation), and mobile passed. The literal
  `pnpm typecheck` entry point first refused the temporary external dependency junction with
  `ERR_PNPM_UNSAFE_MODULES_DIR`; the same workspace command with dependency verification disabled
  passed all four projects. No install was run.
- Full reviewer gate: collection parity **251 files**; **251 files / 2,787 tests passed in 281.46 s**.
  This was the review branch's single complete release run.
- `git diff --check` passed. No production database, real service, build, update publication,
  deployment, feature branch, or `main` state was changed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium. Immediate action: integrate this
accepted-with-fixes review checkpoint into `feature/squad-vs-squad` and run the assembled-feature
gate. Following-stage blocker: merge-seat validation and owner release authorization; Build 18 and
production remain untouched.
