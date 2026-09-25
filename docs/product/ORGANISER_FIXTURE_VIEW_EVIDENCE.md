Status: submitted

# Organiser fixture-officer contacts and check-in counts

**Author:** Codex Third · **branch:** `codex-third/organiser-fixture-view`  
**Base:** `origin/feature/matchday@8244dcc` · **reviewer:** Codex OG  
**Reasoning:** Sol Medium, as required by the active-assignment protocol; the board marked the
privacy review High for its later independent pass.

## Implemented boundary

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

## Validation

| Check | Result |
|---|---:|
| Restored focused contract + real-database suites | 2 files / 52 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Home chair / away chair / ordinary-member refusal matrix | Passed in server and mock suites |
| Collection parity | Exact, 275 files |
| `pnpm test:release` | 275 files / 2,995 tests passed in 158.85 s |
| `git diff --check` | Clean |

No feature-line or `main` merge, migration, production database write, preview, deployment, or
release action was performed.

Next owner: Codex OG. Required reasoning: Sol High. Immediate next action: independently review the
organiser-only disclosure boundary, contact selection, side-count derivation, and server/mock
parity. Following-stage blocker: High privacy acceptance is required before merge-seat integration.
