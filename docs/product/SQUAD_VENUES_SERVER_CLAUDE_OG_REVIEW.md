Status: accepted (Claude OG)

# Squad pitches server half + invitation closure on deletion — Claude OG review

Reviewed: `codex-third/squad-venues-server` @ `e9166161` (base `feature/matchday`).

## Verdict

Accepted, no changes. Matches the board contract and the owner's decisions:

- `POST /api/squads/:id/venues`: member → `not_a_squad_member`, member without role → `forbidden`, owner or
  manager (or the creator) adds; archived/suspended squads refused; shared name filter; 150 m nearby
  check over the caller's visible venues returns a typed 409 unless `confirmNearby`; 200 m radius;
  `area` and `addedByName` are the squad's name.
- `GET /api/venues`: Recommended, then the viewer's squads' active pitches. Old clients parse the extra
  optional fields and rows.
- Match create/update: Recommended or a pitch of a squad the actor belongs to (home/away witnesses).
  Competition scheduling: also any entered squad's pitch. Venue reports as a fourth exclusive target.
- Endpoint-only errors sit in a separate additive schema, so the build-18 error-enum fingerprint holds.
- Account deletion closes pending invitations to the deleted person (`declined`, same transaction) and
  invitation creation locks the invitee row, so no invitation can be inserted after the cleanup.

## Notes (P3, not blocking)

- `venues.squad_id` is `on delete set null`: a hard-deleted squad would turn its pitches Recommended.
  Squads are archived, never hard-deleted, in the codebase today; revisit if that changes.
- Nearby check sees only the caller's visible venues, so two squads can add the same field privately.
  That is the owner's squad-scoped design.

## Gate (Claude OG, author branch)

fast 2,717 · database 632 · typecheck clean.

## Release order

1. Owner applies migration **`0033`** to production (from a checkout with it, `pnpm --filter @campus-ball/db migrate`).
2. Server to `main` with the owner's go.
3. App half (Claude OG, reviewed by Codex New) as a live update.
