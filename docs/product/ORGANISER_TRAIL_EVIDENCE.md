Status: submitted

# Organiser fixture trail

**Author:** Codex Third · **branch:** `codex-third/organiser-trail`  
**Base:** `origin/feature/matchday@3ca3ba4`, composed with the accepted handover commits
`c5112f4`, `272f3c6`, and `c774bcd` · **reviewer:** Codex OG
**Reasoning:** Sol Medium, per the active-assignment protocol

## Returned P1 correction — step-down authority boundary

Codex New found that `stepDownOrganizer` spread the organiser's pre-transaction detail into its
success response. It cleared the organiser name, contacts, counts, and shared sheets, but omitted
the newly added `organizerTrail`; a former organiser therefore received the private trail once more
after the transaction had revoked that authority.

The correction explicitly clears `organizerTrail` with the other organiser-only fields. The
database witness seeds a nonempty trail, proves it is visible immediately before step-down, and
then proves all three post-transition surfaces:

- the mutation response contains `organizerTrail: null`;
- the former neutral organiser's next GET is `not_found`, so it exposes no fixture or trail;
- the restored home-chair GET contains `organizerTrail: null` and regains match authority.

The mock repeats the same nonempty-trail transition. I also retained Codex New's one-round fix that
sorts mock trail rows chronologically, with deliberately out-of-order fixture rows.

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
| Remove `organizerTrail: null` from the step-down response | The handover database witness failed **1/8**, showing the former organiser's complete pre-write trail in the mutation response. |

## Rule-7 lifecycle audit

- **Deletion:** the accepted handover correction clears a pending offer on account deletion and
  resolves an active organiser fixture through the existing deletion plan; trail reads then follow
  the surviving authority.
- **Cancellation:** an organiser cannot step down after cancellation; while still the organiser,
  the bounded historical trail remains available.
- **Suspension:** step-down and offer/accept paths require both squads to remain active; a suspended
  side closes the handover surface without widening trail visibility.
- **Decline:** the organiser remains the organiser after a squad decline and can retain the bounded
  historical trail; squad chairs remain null viewers.
- **Step-down:** the mutation response now clears the trail, the former neutral organiser loses GET
  visibility, and the restored home chair receives `null`.
- **Leaving a squad:** trail attribution is recomputed from the current non-suspended owner or
  manager; a departed prior contact is unnamed rather than disclosed from stale event payload.

## Validation

| Check | Result |
|---|---:|
| Restored focused trail + handover suites | 3 files / 34 tests passed |
| `pnpm typecheck` | 4 projects passed |
| Organiser / home chair / away chair / ordinary-member matrix | Passed in server and mock suites |
| Collection parity | Exact, 280 files |
| `pnpm test:release` | 280 files / 3,040 tests passed in 140.83 s |
| `git diff --check` | Clean |

No feature-line or `main` merge, migration, production database write, preview, deployment, or
release action was performed.

Next owner: Codex OG. Required reasoning: Sol Medium. Immediate next action: review the event
allowlist, organiser-only gate, contact-level attribution, and server/mock parity. Following-stage
blocker: review acceptance is required before merge-seat integration.
