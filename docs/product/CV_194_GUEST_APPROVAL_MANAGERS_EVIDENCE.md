Status: submitted

# CV-194 - squad managers can decide pending guests

**Author:** Codex Third · **branch:** `codex-third/guest-approval-managers`
**Base:** `origin/feature/matchday` at `9d25237`
**Required reasoning:** Sol Medium · **reviewer:** second seat

The exact Expo SDK 57 references for mobile composition and the installed Next.js references for
server/client component boundaries, navigation refresh, and route handlers were read before code
changes. This slice is additive and requires no migration.

## Shipped behavior

- `viewer.canManageGuests` is a server-computed, backwards-compatible capability. Missing values
  parse as `false`, while installed clients can continue using their existing `isHost` controls.
- On an ordinary match, the original caller and active owner/manager of the home squad may approve
  or reject pending guests. Ordinary members and unrelated users may not.
- On an accepted squad match, an active owner/manager may act only on pending guests belonging to
  their own side. Pending guests from the other side remain hidden and return `not_found` if probed.
- A neutral match organiser never inherits squad-side guest authority.
- Mobile and web controls read `viewer.canManageGuests`; every write independently repeats the
  authority check on the server.
- The web app now provides Approve and Reject controls for authorized viewers and refreshes the
  server-rendered match after a successful decision.
- The mock API mirrors production authority and both approval paths.
- Approval and rejection events retain the actual acting user ID, including a non-caller owner or
  manager.

## Permission and behavior evidence

Database coverage exercises caller, owner, manager, ordinary member, unrelated user, and both
sides of a squad match. It proves manager approval, owner rejection, unauthorized approval and
rejection, side-scoped visibility, and event actor attribution. Mock tests separately prove
manager approval, owner rejection, and member refusal. Mobile wiring and view-model tests pin the
capability-driven buttons; web component tests pin visibility, route methods, shared paths, and
server refusal copy.

## False-green probes

Each mutation was applied independently and restored before the clean runs:

| Mutation | Observed failure |
|---|---:|
| restore server approval to caller identity instead of side authority | 2 intended database failures: ordinary manager approval and squad-side controller approval |
| restore the mobile Approve control to `viewer.isHost` | 1 wiring failure |
| suppress the web pending-guest section | 1 authenticated match-view failure |

## Validation

| Check | Result |
|---|---:|
| focused shared/mobile/web tests | 7 files / 201 tests passed |
| focused guest + mock/server parity database tests | 2 files / 90 tests passed |
| full fast checkpoint | 311 files / 2,910 tests passed in 19.65 s |
| full database suite | 43 files / 658 tests passed in 61.74 s |
| shared typecheck | pass |
| web typecheck | pass |
| mobile typecheck | pass |
| `git diff --check` | pass |

The author did not run `test:release`; the broader fast and complete database lanes are the
proportionate author checkpoint, and the release suite stays with integration/review checkpoints.

Next owner: independent review seat.
Required reasoning: Sol Medium.
Immediate action: review the capability boundary, replay one server authority mutation, and accept
or correct the branch in one round.
Following-stage blocker: a second-seat acceptance and merge-seat integration; this branch does not
authorize a feature/main merge, deployment, migration, or production write.
