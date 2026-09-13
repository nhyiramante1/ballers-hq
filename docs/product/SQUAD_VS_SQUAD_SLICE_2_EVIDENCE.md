# Squad versus squad — Slice 2 invitation lifecycle evidence

**Author:** Codex New · **correction author:** Codex OG · **branch:** `codex-og/svs-slice-2-corrections`
**Base:** `origin/feature/squad-vs-squad` at `c379987` · **implementation risk:** Sol High ·
**correction reasoning:** Sol Medium by current dispatch

## Implemented boundary

- A dedicated squad-match create path locks both squad rows in UUID order, requires distinct active
  sides, current home membership, and a public away squad, stores `teamMode: "none"`, persists the
  host's home side, and records creation, invitation, RSVP, and publication events atomically.
- Public opponent discovery reuses the safe squad-search projection, requires an active home
  membership, and excludes the selected home squad.
- Pending invitations are visible to home members and active away controllers, not ordinary away
  members. Acceptance opens visibility to every away member. Detail and summary responses carry the
  two squad references, response state, and viewer-relative capabilities.
- Only an active away owner or manager may accept or decline. Acceptance runs the existing status
  transition once under the match lock; locking additionally requires acceptance, the global floor,
  required roles, and a confirmed player on both persisted sides.
- A home host/owner/manager may convert a pending or declined unlocked invitation. Conversion clears
  opponent state, removes any defended away-side rows, clears the surviving side marker, records the
  removed ids, and returns an ordinary match using the requested existing team mode.
- One active-authority predicate now drives detail capabilities, lineup writes, and cancellation.
  Away controllers gain broad authority only after acceptance; cancellation records the acting
  squad. The mock and HTTP client expose the same additive methods and routes.
- Public guest metadata offers home only while pending, both named sides after acceptance, and none
  after decline. Actual RSVP/add-player/tap-in side validation remains Slice 3, as assigned by the
  accepted design.

No schema or migration changed, no shared/live database was contacted, and the Build 18 baseline was
not regenerated.

## Focused validation

| Check | Result |
|---|---:|
| shared, web, and mobile scoped TypeScript checks | pass |
| Build 18 wire guard + contract/mock/state files | 64 tests passed |
| creation/lifecycle + lineup/cancellation disposable-PGlite files | 44 tests passed |
| test collection parity | 211 files, pass |
| `git diff --check` | pass |

## Held-review corrections

- A suspended away squad now degrades only that list row to `awaySquad: null`; the match and its
  opponent-response state stay visible to roster members, while direct reads and writes retain the
  server's `not_found` boundary.
- Server and mock capability flags consume the same kickoff/cancellation clock boundary as accept,
  decline, and conversion writes. The mock also applies active-squad guards before visibility and
  broad-control writes.
- The parity probe now exercises Slice 2 conversion, response, capability, suspended-opponent list,
  and direct-read behavior against both implementations.
- Creation notifies active away controllers, decline notifies home controllers, and cancellation
  names the represented squad in both its event and push copy. An exclusive controller is inferred;
  a controller of both squads must send `actingSquadId`, preventing the audit row from guessing.

Correction validation: 3 shared files / 51 tests, the mobile HTTP seam / 27 tests, and 3
disposable-database files / 46 tests passed; shared, web, and mobile scoped typechecks passed;
collection parity is exact at 212 files. A combined replay that removed suspended-away isolation,
closed-state capability gates, active-squad mock refusal, notification wiring, and the dual-side
choice failed 9 tests across the shared, server, and parity suites before every mutation was
restored. The worktree dependency junction points at `main`, so database tests and scoped typechecks
used temporary source aliases for this isolated feature branch; those aliases were removed before
the checkpoint.

The author did not run the full release suite. The independent Slice 2 reviewer owns the cohesive
review; the feature milestone merger owns the eventual single full release gate.

## False-green probes

Each mutation was applied alone and restored before the clean run:

| Mutation | Observed failure |
|---|---|
| count home twice instead of requiring a confirmed away player | 2 lock-boundary assertions failed |
| expose pending matches to every away member | pending-away visibility assertion failed |
| persist the caller's team mode instead of forced `none` | dedicated-creation assertion failed |

## Review focus and following boundary

Review the sorted squad-row lock, refusal equivalence for unusable opponents, active-role checks,
pending/accepted visibility SQL, transition/event uniqueness, conversion cleanup, and mock/server
error precedence as one cohesive batch. Slice 3 must add side selection to RSVP, controller-add, and
public guest ingress; side-scoped pending-guest decisions; fixed-side lineup constraints/generation;
and same-side ratings before product surfaces can ship.

**Next owner:** Codex Third, independent Slice 2 reviewer.
**Required reasoning:** Sol High.
**Immediate action:** review this branch as one invitation-lifecycle boundary, then merge only to
`feature/squad-vs-squad` if accepted.
**Following-stage blocker:** Build 18 clearance plus accepted Slice 3; no preview/production writes,
deployment, or `main` integration before both gates.
