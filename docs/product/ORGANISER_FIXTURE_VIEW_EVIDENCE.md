Status: submitted

# Organiser fixture privacy projection, contacts, and check-in counts

**Author:** Codex Third · **branch:** `codex-third/organiser-fixture-view`  
**Base:** `origin/feature/matchday@8244dcc` · **reviewer:** Codex OG  
**Reasoning:** Sol Medium, as required by the active-assignment protocol; the board marked the
privacy review High for its later independent pass.

## Round-two P1 correction

- The returned P1 is closed at the shared outbound boundary used by both the real service and the
  mock. A neutral organiser now receives an empty legacy `players` array, so account ids, avatars,
  RSVP state and timestamps, exact check-in times, attendance, reliability badges, ratings, and
  preferred positions cannot cross through the old field.
- `organizerTeamSheets` is an additive, organiser-only projection. Each side is independently
  either `null` when its controllers kept the sheet private, or an array containing only display
  name, optional shirt number, team, and assigned lineup slot. It contains no row id or account id.
- Tests mirror sharing in both directions: home shared / away private, then home private / away
  shared. They assert the complete safe row rather than checking only selected forbidden fields.
- Non-organisers receive `organizerTeamSheets: null`; older payloads also parse an omitted field as
  `null`.

## Original implemented boundary

- `MatchDetail` gains two additive nullable, detail-only projections:
  `organizerSquadContacts` and `organizerCheckInCounts`.
- Both projections are populated only when `loadSquadMatchAuthority` identifies the current viewer
  as the neutral organiser. Home and away chairs, ordinary squad members, and ordinary matches
  receive `null`.
- Each squad contributes at most one contact display name. Selection is deterministic: the
  earliest active owner, then the earliest active manager. No user id, email, phone number,
  Snapchat handle, roster, RSVP, rating, or lineup is added.
- Check-in readiness is two non-negative side totals derived from persisted check-ins. No player
  identity is attached to either count.
- The mock applies the same organiser-only projection and owner-before-manager contact rule.
- Older clients safely ignore the new properties; older payloads parse both missing properties as
  `null`. No summary or public-match contract changed.

## Privacy and chair evidence

- The real-database witness gives the organiser both squad contacts and differentiated check-in
  totals of home `2` / away `1`.
- The same fixture is read from the home chair, away chair, and an ordinary home member; all three
  receive `null` for both fields.
- The mock repeats organiser projection and all three non-organiser refusals.
- The ordinary and legacy contract witnesses project `null` rather than synthesising readiness.

## Mutation sensitivity

Each disclosure mutation was applied independently and restored before final validation.

| Mutation | Red evidence |
|---|---|
| Populate server fields for every viewer of an organiser fixture | Real-database chair witness failed on leaked side counts. |
| Populate mock fields for every viewer of an organiser fixture | Mock chair/member witness failed on leaked contacts and 2–1 counts. |
| Restore the legacy organiser `players` payload | Both the real-database and mock tests failed, printing the leaked ids, RSVP/check-in timestamps, ratings, and other private fields. |

## Validation

| Check | Result |
|---|---:|
| Restored focused contract + real-database suites | 2 files / 52 tests passed |
| Four-project TypeScript gate | Passed; invoked underlying compiler directly because pnpm correctly refuses a cross-worktree dependency junction |
| Home chair / away chair / ordinary-member refusal matrix | Passed in server and mock suites |
| Collection parity | Exact, 275 files |
| Correction release checkpoint | Exact parity at 275 files; all 2,995 assertions passed. The sandboxed run reported only an embedded-Postgres executable-bit teardown error through the shared dependency junction. |
| Isolated failed concurrency file, outside sandbox | 1 file / 8 tests passed in 9.09 s; clean teardown confirmed the release failure was environmental |
| `git diff --check` | Clean |

No feature-line or `main` merge, migration, production database write, preview, deployment, or
release action was performed.

Next owner: Codex OG. Required reasoning: Sol High. Immediate next action: round-two review of the
complete organiser payload, both sharing directions, and the server/mock mutation witness.
Following-stage blocker: High privacy acceptance is required before merge-seat integration.
