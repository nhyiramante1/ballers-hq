# Lineup growth preserves controller edits (#303)

Branch: codex-og/lineup-respects-edits. Base: origin/main c841b58d.

## Cause and affected paths

The ordinary-match branch of refreshProvisionalAutomaticLineup considered every ordinary
lineup resizable, even when its current event was lineup.updated. Roster growth therefore
called generatedAssignments and fillLineupFormation again. The refill resized positional
rows and could move a controller's existing placements. The lock path independently called
generateAutomaticLineupOnLock and could also overwrite manual placements. These are the
code paths reproduced in disposable database tests; no production database was inspected.

RSVP, guest approval, controller add, roster edits and role/lock transitions flow through
applyStatusTransition. Match creation also calls the provisional refresh. Check-in used to
skip lineup refresh even though a scheduled-late player becomes eligible at check-in.
Attendance vouch/undo can change that eligibility too. Shadow-profile linking changes account
identity, not confirmation eligibility or placements, so it needs no extra generation.

## Result

Generated lineups rebalance on roster growth. Manual ownership comes from per-side sources
or the latest applicable lineup.updated event. Automatic refresh events retain manual-side
metadata so a later generated-side refresh cannot forget a manual side. An explicit Generate
still rebalances the represented lineup, and Save still marks it manual.

Manual growth retains surviving player/team/position/ordinal assignments and any deliberate
bench. New eligible players enter the smaller ordinary side, breaking equal-size ties by
lower average rating (the shared start rating applies to unrated players). They take their
first available preferred position; goal has one slot, while outfield rows scale as in the
editor. Without an available preference, they join an outfield row. Existing players are
never displaced. A real squad opponent fixes each newcomer to their persisted squad side.
Typed off-app opponents remain one home side.

The existing editor capacity is authoritative: ordinary and off-app games use maxPlayers
as a total; squad challenges use floor(maxPlayers / 2) per side. A null maximum is unlimited.
The normal create-screen defaults are 10 to lock and 14 maximum, matching the owner's
14-player example. This patch does not hard-code 14 or change those defaults. Overflow is
recorded as confirmed bench membership, keeping lineup staleness false on repeat passes.

Writes remain inside the match transaction and advance the shared revision. Challenge
refresh writes are scoped to changed squads, including updatedAt, leaving opposing rows
untouched. Check-in and attendance repairs use the same refresh. Controller additions after
full time may refresh during their existing authorized correction window. No new schema,
API field, notification path, UI copy, or migration is introduced.

## Reviewer follow-up (#304)

The threshold-guest parity probe failed because its database seed discarded the guest's
preferredPositions while the mock retained them. Both server placement functions already
read guestPreferredPosition, and both mock placement functions already read preferredPositions.
Dropping the preference from either implementation would remove requested guest behavior.
The parity seed now persists guest jersey and primary preferred position, matching the existing
guest-ingress mapping. The threshold-lock regression runs with no preference and each of gk,
def, mid and fwd, verifies the stored input, and compares exact slots through approval, lock,
withdrawal and recovery. All 80 tests in the parity probe pass with identical inputs.

## Validation and handoff

Focused database tests cover generated/manual joins, smaller-side and rating-tie placement,
preferred positions, full pitches, real RSVP/approval/add/check-in entry points, lock,
historical adds, explicit regeneration, repeated passes and challenge-side isolation.
Shared unit and mock tests exercise the same placement/capacity policy. Exact commands,
counts and logs are retained in the task workspace outputs/lineup-respects-edits/review.md.
Next route type generation and shared/web typechecks pass. The requested fast suite is run;
the full release suite and whole database suite are not run. No live activation is performed.

Next owner: Claude OG. Required reasoning: medium. Immediate next action: review #303 and
run the main merge gate. Blocker/approval: separate owner confirmation before main merge,
deployment or live activation. Feature-branch push is authorized through the guarded script.
