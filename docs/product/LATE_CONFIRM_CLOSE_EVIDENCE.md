Status: ready for review

# Attendance close includes post-lock confirmations (#232)

Branch: `codex-new/late-confirm-close`. Assigned settled base: `feature/matchday@5d6012bd`.
Claim commit: `1a735e25` (`start: include late confirmations in attendance close`).

## Change

For a locked match with a recoverable lock snapshot, adjudication now considers the union of that
snapshot and the verified players confirmed at attendance close. It resolves shadow-profile claims
after combining both sources and deduplicates the resolved IDs. A player confirmed after lock can
therefore become no-show instead of remaining unknown indefinitely.

The lock snapshot remains necessary: a player who dropped out inside the no-show window is no
longer confirmed at close, but must retain the same accountability as before. The existing candidate
predicate still excludes checked-in players, resolved attendance, waitlisted players, and host-added
guests, and forgives a dropout before the reconfirmation cutoff. Approved web guests remain eligible.

New close events identify the source as `locked_and_confirmed_at_close`. Never-locked matches still
use `confirmed_at_close`. No additional database read, schema, migration, schedule, grace deadline,
rating rule, or client change is introduced.

## Boundaries retained

- Existing adjudication records remain idempotent. This does not re-adjudicate historical matches,
  including the reported EZ DUB example; the existing unknown-player vouch hotfix remains available.
- Locked legacy matches without a recoverable snapshot still skip safely. Recovering their
  historical dropout accountability is outside this change.
- A player who joined after lock and then dropped out before close is not in either roster source.
  This preserves the requested union boundary; it does not add RSVP-history reconstruction.
- Attendance close remains at the existing scheduled/recorded full-time grace deadline from
  #228/#229/#230. The new branch starts after those integrations, rather than stacking on the old
  lineup-grace author branch.

## Real database evidence

Seven added cases share the existing attendance database file and lifecycle:

- Home and away post-lock confirmations without a check-in become no-show and can be vouched for
  by their normal same-side controller.
- A post-lock checked-in player retains late attendance. Unverified, waitlisted, and host-added
  rows remain unknown, while a verified web guest is marked alongside an absent member.
- A lock-snapshot player who drops out before the free cutoff stays unmarked; one who drops out
  inside the no-show window becomes no-show.
- A claimed lock-snapshot guest that resolves to a currently confirmed member is marked once;
  replaying attendance close does not duplicate the event.
- A locked match missing its lock snapshot retains the safe skip.

Fixtures establish explicit lock and subsequent RSVP timestamps. Both squad chairs are covered.

## Mutation evidence

Each probe was applied individually and restored before clean validation:

| Probe | Observed failure |
| --- | --- |
| Restore snapshot-only adjudication | Three post-lock database cases fail: both chairs and the confirmed guest/member partition |
| Use confirmed-at-close only | The locked player's late-dropout database case fails; the free-dropout control stays green |

## Validation

- Initial focused database/unit run: 2 files / 43 tests passed.
- Final full workspace typecheck: passed for shared, database, mobile and web.
- Final release gate: parity 379 files; 379 files / 3,806 tests passed in 98.12 seconds.
- `git diff --check`: passed.

Dependencies reuse the existing local installation through worktree links. The pnpm dependency
preflight is disabled for this linked worktree; no package installation was performed.

Next owner: Codex Third. Required reasoning: Sol medium. Immediate action: review the union,
dropout preservation, guest resolution, and real-database witnesses. Blocker: independent acceptance
before integration. Production publication and any historical repair remain with the owner.
