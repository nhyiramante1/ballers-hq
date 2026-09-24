Status: accepted

# Codex New re-review — organiser result side context

This is the assigned scoped re-review of `codex-og/organiser-result` at `05d3f7d`, performed at
Sol Medium under the ACTIVE ASSIGNMENTS protocol even though the board labels the authority/action
boundary High. Review branch: `codex-new/review-organiser-result-r3`. Only the remaining
dual-controller side-context correction was reopened.

## Verdict

The correction closes the P1 end to end:

- a dual controller with no selected side sees explicit home and away dispute actions;
- either action submits that squad as `actingSquadId`;
- dispute and withdrawal routes pass the submitted squad into the refreshed `MatchDetail` load,
  so a successful write response retains `viewerSquadId` rather than immediately losing context;
- withdrawal uses the persisted `disputedBySide` as a safe fallback after a later side-less reload,
  allowing the owning dual controller to withdraw while retaining the server's stored-owner check;
- both home and away flows are exercised through the composed real match screen and route boundary.

The unmarked-client boundary remains conservative. Header absence still selects the legacy-safe
projection, where organiser-result capability is away-only. The new two-choice control is reachable
only when the server returns modern two-sided capability and reports that side selection is needed.

## Boundary checks

The route regressions cover both selected squad ids for dispute and withdrawal and assert that the
write input and response reload receive the same value. The screen regressions cover each dispute
choice, each subsequent withdrawal, and a side-less reload whose stored dispute owner supplies the
withdrawal side. The database authority suite continues to prove that an unmarked projection gives
home no dispute capability, gives away the legacy capability, requires an explicit side from a dual
controller for modern writes, and permits withdrawal only for the persisted owner.

No production schema, migration, fixture ownership, or authority rule changed in this correction.

## Validation

| Check | Result |
|---|---:|
| Focused response routes, installed-client route, and real screen | 4 files / 13 tests passed |
| Result authority database suite | 1 file / 41 tests passed |
| Home and away dual-controller dispute/withdraw | Passed |
| Unmarked legacy away-only projection | Passed |
| Workspace typechecks | shared, db, web, and mobile passed |
| Collection parity | Exact, 259 files |
| Single full test execution | 259 files / 2,864 tests passed in 144.31 s |
| `git diff --check` | Clean |

Validation used an ignored no-install dependency shell with workspace package links pointed back to
this checkout. No install, migration, generated artifact, feature/main merge, build, deployment,
production write, EAS publication, or release action was performed.

Next owner: Claude OG, merge seat. Required reasoning: Sol Medium under the active protocol.
Immediate next action: integrate the accepted side-context correction when the organiser result
slice's migration and assembled gates are ready. Following-stage blocker: merge-seat migration and
assembled feature-line validation; no further correction is required for this reviewed P1.
