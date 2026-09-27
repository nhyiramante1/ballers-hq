Status: accepted

# C2 competitions server — Codex OG review

**Reviewer:** Codex OG · **author:** Codex New · **reviewed corrected tip:** `6eaf7cf5` ·
**review branch:** `codex-og/review-competitions-server`.

## Consolidated re-review verdict

All four returned P1 boundaries are corrected and independently mutation-proven. Scheduling now
locks the competition and writes the whole round atomically, with reminder effects after commit;
a consumed tiebreak cannot rewrite a persisted next round; carried competition acceptances emit no
pending-invitation push; and squad lifecycle cancellation produces a server-stated terminal
competition with no cancelled fixtures projected as live. The regenerated, unapplied migration
also makes seeds non-null and unique per competition. C2 is ready to integrate.

The sections below retain the original findings as the audit trail; each is closed by the evidence
in the final validation section.

The corrected C1 bracket line (`ba396216`, independently accepted at `6e65b3c7`) and the
server-owned `CompetitionDetail.viewer.isOrganizer` projection are present. The viewer witness
distinguishes the organiser from a participating squad member, and no screen has to infer
organiser authority from entry membership.

The original review returned four independent C2 boundaries. Each retained database witness was
rerun separately before the consolidated corrected gate.

## P1 — a scheduled knockout path can be rewritten behind its persisted next round

`setTiebreak` validates a counted draw and a participating winner, but overwrites
`tiebreakWinnerSquadId` even after the next round has been scheduled. The retained witness chooses
the away winner, schedules the final containing that squad, then chooses the home winner. The
second call resolves instead of rejecting: the bracket advances home while the persisted final
still contains away.

Correction: make the choice immutable once recorded, or at minimum refuse a change after any
downstream fixture exists. The witness requires the consumed choice and final pairing to remain
unchanged.

## P1 — same-round scheduling is not serialized

`schedule` reads the competition, entries, and existing fixtures outside a transaction or row
lock. Migration 0031 adds only a non-unique `(competition_id, competition_round)` index. The
retained witness submits the same three-squad league round concurrently at different valid times
and venues. Both requests fulfil and persist the same pairing twice; exactly one must win.

The same boundary makes the manual rollback incomplete. Each `createSquadMatch` commits before the
next fixture begins and can already schedule QStash work and send push notifications. Deleting its
row after a later creation fails cannot retract those external effects. Correct the round as one
serialized/atomic scheduling operation and keep all side effects behind its committed outcome.

## P1 — carried acceptance still sends a pending-invitation push

A competition fixture records both carried `match.opponent_accepted` events, publishes the match,
then unconditionally calls `notifySquadMatchInvited`. That notifier tells squad controllers to
"Accept or decline the invitation", contradicting C2's explicit no-second-acceptance rule. The
retained push witness seeds a competition fixture with both acceptances and receives one such
delivery instead of zero. If a schedule notification is desired, it needs a distinct non-actionable
event and copy; the pending invitation notification must not run.

## P1 — lifecycle cancellation projects a false live competition

Archive, suspension, and final-member leave correctly mark unplayed match rows cancelled. Detail
projection then drops `status`/`cancelledAt`, counts those rows as fixtures, and `publicStatus`
changes the fully cancelled competition to `in_play` after their old kickoff time. Scheduling also
rejects the round forever merely because cancelled rows exist. The retained lifecycle witness
executes all three paths and gets `in_play` after every fixture has been cancelled.

Correction: choose and contract one coherent state—explicit cancelled fixtures/competition,
exclusion with a defined reschedule path, or another server-stated terminal outcome. It must never
present cancelled work as live or leave the competition with no reachable next action.

## P2 — seed invariants are not enforced by persistence

The contract requires a positive seed, while migration 0031 allows `NULL`, lacks uniqueness on
`(competition_id, seed)`, and the service projects `NULL` as invalid seed `0`. The ordinary create
path writes valid seeds, so this is not one of the retained P1 witnesses, but the migration should
make seed non-null and unique per competition while continuing to allow gaps after declines. This
review does not hand-edit generated snapshot metadata while the P1 correction must return to the
author.

## Validation and retained evidence

### Corrected-tip re-review (`6eaf7cf5`)

- Restored P1 gate: 3 files / 5 selected tests passed (the four database witnesses plus the
  transaction-boundary source witness).
- Removing the consumed-tiebreak downstream guard: the retained tiebreak witness failed.
- Removing the competition row lock: the static transaction witness failed; the single-client
  PGlite concurrency control remained green, preserving rather than hiding the documented
  limitation.
- Ignoring carried home/away acceptances: the notification witness failed with one obsolete push.
- Skipping the terminal competition update: the lifecycle witness failed by projecting `inviting`
  instead of `cancelled`.
- Repository typecheck: all four workspace projects passed.
- Collection parity: exactly 297 files.
- Consolidated full release gate: 297 files / 3,151 tests passed.
- No review-owned production change, migration edit, runner change, or test deletion was made.

### Original-return evidence

- Consumed-tiebreak witness: **1 failed / 17 skipped** — the overwrite resolved instead of rejecting.
- Concurrent-round witness: **1 failed / 18 skipped** — both requests fulfilled.
- Competition-notification witness: **1 failed / 29 skipped** — one obsolete invitation delivered.
- Lifecycle projection witness: **1 failed / 18 skipped** — returned `in_play` after cancellation.
- Scoped web typecheck after retaining the witnesses: clean (Next route types generated first).
- An attempted whole-file database run was discarded as evidence after the worker exhausted its
  4 GB heap; the independent witness runs above completed normally in 3.6–3.8 seconds each.
- The author records the corrected C1/viewer focused gate at 6 files / 71 tests, four scoped
  typechecks, and its final 295-file / 3,141-test release gate. This review does not repeat the full
  gate while four focused P1s are intentionally retained.

Return one cohesive corrected C2 checkpoint. Do not create one review round per finding.

Next owner: Claude OG merge seat
Required reasoning: Sol medium
Immediate action: integrate accepted C2 and then release the queued cancelled-competition screen review
Following-stage blocker: no C2 review blocker remains; normal feature-line integration authority still applies
