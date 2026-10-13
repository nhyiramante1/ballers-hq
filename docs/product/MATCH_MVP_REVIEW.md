Status: accepted with fixes

# Match MVP independent review

Reviewed `codex-og/match-mvp` at `874af92` against the owner-approved design in
`MATCH_MVP_DESIGN.md`.

## Corrections made in review

- Candidate projection now omits a person the viewer explicitly blocked while continuing to show
  a person who blocked the viewer. The symmetric write check remains authoritative and returns the
  same generic refusal, so the read does not become an incoming-block oracle.
- Mock state now clones seeded MVP ballots. Previously a fixture could seed a revealed contest and
  the mock silently discarded every ballot.
- Mock player, profile, player-list, and squad-member reads now derive the same revealed global MVP
  award count as the server. Before this correction the mock always exposed the fixture's stale or
  absent count even when its own revealed match named a winner.
- Added focused real-database and mock regression coverage for both block directions, ballot-state
  cloning, revealed results, and career-count propagation.

## Review conclusions

- Voters and candidates are constrained by the shared attendance, verification, window, self,
  persisted-side, and symmetric-block policy. Guests can be candidates but cannot authenticate as
  voters.
- Accepted squad matches settle one contest per persisted side; ordinary matches settle one overall
  contest. Three ballots are required and ties materialize joint awards.
- MVP settlement runs inside the existing rating-reveal transaction. The unique award key and the
  existing `already_revealed` path make retries idempotent and prevent a second notification.
- Raw ballots and internal vote counts do not enter match, profile, squad, notification, or mobile
  wire payloads. Before reveal the match exposes only the viewer's own saved selection and a pending
  state; after reveal it exposes winner identity or `not_enough`.
- New contract fields are optional/defaulted so old clients ignore a new server and new clients hide
  MVP controls against an old server. The ballot stays inside the existing rating screen.
- Player and squad surfaces aggregate only materialized award rows and do not introduce a ranking.

## Verification

- Scoped policy/client/route tests: 89 passed.
- Reviewer mock/policy/view-model tests: 49 passed; restored mutation witness: 2 passed.
- MVP and reveal-push database tests: 8 passed against an ephemeral PGlite harness.
- Shared, database, web, and mobile typechecks: passed.
- Release collection parity: 367 files.
- Release run: 366 files and 3,663 tests passed. The remaining unrelated concurrency file could not
  start its embedded PostgreSQL process because the host returned `uv_os_get_passwd ENOMEM`; the
  isolated retry reproduced the same host failure before those five assertions ran. Three tests in
  that file which do not need the embedded server passed.
- Mutation replay: replacing the cloned ballot map with an empty map made the new revealed-result
  regression fail (`awarded` became `not_enough`). Restoring the clone returned the test to green.

Migration `0035_opposite_bug.sql` and its schema/journal entries were reviewed but were never applied
to a shared or production database. Database verification used only the disposable test harness.
