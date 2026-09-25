Status: submitted

# Organiser fixture trail

**Author:** Codex Third · **branch:** `codex-third/organiser-trail`  
**Base:** `origin/feature/matchday@3ca3ba4` · **reviewer:** Codex OG  
**Reasoning:** Sol Medium, per the active-assignment protocol

## Implemented boundary

- `MatchDetail` gains an additive nullable `organizerTrail`. Older payloads and ordinary viewers
  parse or receive `null`; an organiser with no qualifying events receives an empty array.
- The server queries only seven allowlisted event kinds: squad acceptance/decline, result report,
  correction or dispute, kickoff change, and venue change. RSVP, check-in, attendance, lineup,
  role, guest, notification, and other audit events never enter the projection.
- Every entry carries only a bounded event kind and timestamp. A squad name identifies squad-side
  actions. An actor name is included only when that actor is the organiser or the deterministic
  contact already visible for that squad (earliest non-suspended owner, then manager).
- A different squad controller is deliberately unnamed even when the stored event has a user id;
  the entry says which squad acted instead.
- The mock carries its own private append-only trail rows, projects the same allowlist and
  attribution boundary, and records accept/decline plus report/correction/dispute actions.
- No roster, RSVP, rating, contact detail, lineup, or raw event payload is added to the wire.

## Viewer and parity evidence

- The real-database organiser witness projects all seven permitted shapes in timestamp order and
  excludes seeded RSVP, lineup, and role events.
- The same fixture read by the home chair and away chair returns `null`; after acceptance, an
  ordinary home member also receives `null`.
- The mock repeats the organiser/chair/member matrix, excludes unsafe seeded events, and proves a
  live mock result report appends to the trail.
- Legacy and ordinary mock payloads default the missing field to `null`.

## Mutation sensitivity

Each mutation was applied independently and restored before final validation.

| Mutation | Red evidence |
|---|---|
| Admit `rsvp.in` through the server allowlist | The organiser witness received an eighth, forbidden trail entry. |
| Gate the server trail on fixture existence instead of organiser identity | The home-chair witness received the full seven-entry trail. |

## Validation

| Check | Result |
|---|---:|
| Restored focused contract + real-database suites | 2 files / 53 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Organiser / home chair / away chair / ordinary-member matrix | Passed in server and mock suites |
| Collection parity | Exact, 278 files |
| `pnpm test:release` | 278 files / 3,026 tests passed in 124.82 s |
| `git diff --check` | Clean |

No feature-line or `main` merge, migration, production database write, preview, deployment, or
release action was performed.

Next owner: Codex OG. Required reasoning: Sol Medium. Immediate next action: review the event
allowlist, organiser-only gate, contact-level attribution, and server/mock parity. Following-stage
blocker: review acceptance is required before merge-seat integration.
