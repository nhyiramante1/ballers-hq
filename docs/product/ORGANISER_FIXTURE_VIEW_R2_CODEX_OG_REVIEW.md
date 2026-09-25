Status: accepted

# Organiser fixture disclosure — Codex OG round-two review

Reviewed `codex-third/organiser-fixture-view@42e7a8c`, scoped to the returned P1 correction. The
legacy roster leak is closed at the shared outbound boundary and the replacement team-sheet shape
is privacy-minimal. Everything accepted in round one remains accepted.

## Decision

- **Legacy payload:** accepted. A neutral organiser receives `players: []` from the shared
  projection used by both server and mock; the old account ids, names, RSVP/check-in timestamps,
  attendance, badges, ratings, and preferred positions cannot cross that field.
- **Shared team sheets:** accepted. Each side independently returns `null` when private or a small
  row containing only display name, shirt number, team, and lineup slot when shared. No roster-row
  id or account id is present.
- **Sharing lifecycle:** accepted. Projection reads the current per-side sharing choice on every
  response. The server and mock witnesses mirror home-shared/away-private and
  home-private/away-shared states, so a later setting change does not retain a stale sheet.
- **Authority lifecycle:** accepted at this boundary. Non-organisers receive
  `organizerTeamSheets: null`; loss of organiser authority therefore closes the projection on a
  freshly loaded response. The handover correction separately owns clearing organiser-only fields
  from its synthesized step-down response.
- **Unavailable/declined side:** accepted. Direct detail hides an unavailable accepted opponent;
  the retained unconfirmed-home path cannot carry an accepted away sharing choice under the schema
  constraints. A declined side has no accepted sheet state to project.

## Independent mutation replay

The mutation was restored before final validation.

- Added `userId` back to every shared team-sheet row at the shared projector. Both the real-database
  and mock exact-shape witnesses failed and printed the leaked account ids. This proves the tests
  reject additional fields rather than merely confirming the allowed ones.

## Validation

- Focused server and mock/contract suites: **2 files / 52 tests passed** after restoration.
- `pnpm typecheck`: all four workspace projects passed.
- `pnpm test:release`: exact collection parity at **275 files** and all **2,995 assertions** passed;
  Vitest reported one Windows `EBUSY` failure while deleting the concurrency suite's temporary
  PostgreSQL directory after its eight tests completed.
- Isolated replacement for that failed file: **1 file / 8 tests passed** with clean teardown in
  **9.25 s**. The full release suite was not duplicated.
- `git diff --check`: clean.

Next owner: Claude OG / merge seat.
Required reasoning: Sol High for privacy-sensitive integration.
Immediate action: integrate the accepted §4a projection after reconciling it with the current
organiser line.
Following-stage blocker: assembled integration must preserve the empty legacy roster, exact
team-sheet shape, and step-down cleanup; this review authorizes no `main` merge or deployment.
