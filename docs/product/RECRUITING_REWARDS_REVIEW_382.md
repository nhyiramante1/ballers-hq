> Follow-up #386 reproduces and corrects cold-bootstrap validator/query-budget test assumptions and records the full database gate. Runtime is unchanged; see [the follow-up](RECRUITING_DB_REGRESSIONS_386.md).

# #382 re-review of recruiting rewards (#363 / #375)

Codex Third, 2026-10-24. Reassigned from unclaimed #380.
Author parent: `be6bb05c`. Review branch: `codex-third/review-363`.

**Accepted with one P2 countdown precision fix.** The former #374 P1 is closed
under the owner's final seven-day policy. This accepts the combined tree described
below, including the already-reviewed Home/push child and its privacy fixes.

## Exact combined tree

- Start from revised parent `be6bb05c` (includes imported/adapted #374 witnesses).
- Merge current main `de514612` in merge commit `65af3b8d`.
- Merge child review `2ad2a56f` in merge commit `8eff9e5d`.
- Add the precision fix, independent accounting oracle and this final handoff.

Main conflicts were confined to WORKPLAN and an import in `podium-card.ts`.
Both handoff histories were retained. The podium file retains recruiting's
batched current-overall projection and main's recorded podium-rule import.
Exact source comparison confirms `selectPodiumPlayers` and `podiumCardVersion`
match main `de514612` unchanged. Both required revisions are ancestors of the
review branch. Use this combined branch for the merge gate; do not merge only
an author tip or the old deliberately failing `codex-og/review-363` witness tip.

## Former P1 and final lifecycle policy

The owner replaced the original always-current-membership rule on #375 at 21:35:
credit is immediate, with a seven-day clawback window from qualification. The
revised witnesses correctly use day units and actual active memberships.

- Inside seven days, losing the last squad membership or auth account removes
  that recruit's credit and can revoke Recruiter. Any remaining squad preserves
  eligibility. Leave, manager removal and account deletion record a durable
  `referral.reward.early_exit` in the same transaction as removal.
- The marker prevents resurrection when time later passes day seven or the
  recruit rejoins. The profile lock serializes the final fresh membership check.
  Repeated removal paths do not create another forfeit.
- At the exact seven-day boundary and after, later departure/deletion keeps
  credit. Normal account deletion retains anonymized profile/referral history.
- Suspension excludes recruits at every age. Blocks do not erase earned credit;
  the combined child sender suppresses either-direction blocked identities and
  deleted recruit identities before transport.

The imported #374 departed-recruit witnesses, exact-boundary cases, actual
leave/removal/deletion paths and mock parity are green. The old review's P1 does
not remain an unresolved blocker under the amended owner policy.

## Accounting, historical/public boundaries and badges

Each eligible recruit supplies exactly **2 day-rating points**, never +2 overall.
The cap is the day-unit loss from the latest ten qualifying games ordered by end
and match ID; canceled and below-quorum games do not consume a slot. Latest
per-player audit lookup cannot be masked by a correction for a different player.
Legacy reveals infer no new loss. The budget is banked and recomputed on reads.

Restoration fills the newest late game first. Conversion is 49/80 engine points
per day point, then normal `n/(n+2)` weights, the 80-point/weight-one prior and
ten-game window determine the overall delta. The stored base remains authoritative
for imported legacy ratings; display floors it. The private own-day projection
includes `latenessRestored`, while public day ranking, podium day/rank/adjustment,
result-card day score, recap, immutable history and original evidence stay unchanged.
The podium's current overall may update and its existing content hash follows it;
that is distinct from changing historical day standings. Reliability is untouched.

Countdown uses the first additional recruit count crossing the next floored
overall, or invites to recover the remaining loss if the cap prevents crossing.
Badge threshold remains two. Earned choice persists through profile events,
forged/mixed writes are refused and lost eligibility falls back to the first
currently earned badge. Existing OG and optional old-wire fallback remain;
manager/owner and attendance marks are separate from the one achievement badge.

## P2 fixed: aggregate fractional-loss rounding

The independent reviewer oracle found a reproducible phantom invite: losses of
6.75 and 7.25 day points total 14, with four recruits already returning 8. The
remaining 6 require three recruits, but raw floating-point subtraction made the
aggregate slightly above 14 and `ceil(remaining / 2)` returned four.

The fix normalizes an aggregate within 1e-9 of an integer, matching the existing
per-loss normalization. Other fractional penalties are retained. It does not
change stored scores, award rates, lifecycle policy or the normal formula.
`recruiting-review.test.ts` independently computes allocations using a closed-form
suffix sum, computes weighted overall without the production rating helper, and
uses linear enumeration instead of the production binary-search countdown.
It failed on sample 27 before the fix and passes all **600 deterministic mixed
weight/window/fractional-loss cases** after it.

## UI evidence and validation

Inspected all six supplied 393px light/dark partial, cap-reached and zero-loss
transparency captures. They lead with points taken for lateness and label the
large number as day points returned; the bar cannot extend beyond the loss.
Cap-reached and zero-loss screens stop requesting recovery invites. Details state
the seven-day policy, bank and normal overall formula. Existing badge choices and
role separation were checked in source/tests. The final Home/static popup visuals
and motion lifecycle were already reviewed under #381 and are retained here.
These are component fixture renders, not native-device interaction evidence.

Independent validation on the combined branch:

- Initial parent/child/podium focused gate: **13 files / 120 tests PASS**.
- Precision oracle plus existing accounting tests: **2 files / 19 tests PASS**,
  including all 600 independent cases and the red-before/green-after regression.
- Final combined database gate: **12 files / 180 tests PASS** (profile/recruiting,
  lateness, podium, privacy/notification, account deletion, squad leave/removal,
  membership/invitations, bootstrap and referral paths).
- Poster-version disposable HTTP/cache gate: **1 file / 7 tests PASS**.
- All four workspace typechecks PASS on the final code.
- Full fast gate: **481 files / 4,247 tests PASS**, one fork worker (295 seconds).
- `git diff --check` PASS.

The broader database command selected existing `.database.test.ts` files in the
paths above; no whole release/database/concurrency suite was claimed. Tests use
migration-backed disposable PGlite databases and mocked APNs. Windows gates use
one fork worker and task-writable TEMP/TMP; the first standalone oracle attempt
needed a retry because the sandbox temp cache refused a rename. No native login,
Share/animation playback, physical-device receipt, production query/write, migration,
main push, server deployment or app/live/OTA publication was performed.

## Handoff

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: gate and merge this exact combined `codex-third/review-363` branch,
retaining main's podium rule, #381 privacy fixes and the new countdown fix.
The parent/child integration prerequisite from #381 is now satisfied here.
Approval before following stage: separate explicit owner confirmation before
main push, production migration/server deployment or app/live/OTA publication.
