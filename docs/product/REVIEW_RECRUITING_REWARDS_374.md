> Historical review of the superseded 2ea45ca9 behavior. Its P1 is closed under the amended owner policy in #382; see [the combined re-review](RECRUITING_REWARDS_REVIEW_382.md). Original evidence is retained below.

Status: changes required (P1)

# Independent review #374 — recruiting rewards (#363)

Codex OG, medium-scope review as assigned. Author: Codex New.
Reviewed `codex-new/recruit-restore-badges` at `2ea45ca9a1b3c95ce40265d85bfa62c1741bc6fd`,
base `296a20ea`. Evidence/witness branch: `codex-og/review-363`.

## P1 — departed recruits keep supplying rating credit, bank and Recruiter eligibility

The assigned review explicitly requires that the reusable bank be recomputed from current
eligibility, with **no credit from deleted, suspended or left recruits**. The production
qualified-count SQL in `apps/web/src/server/profile/recruiting.ts:35` checks a sticky
`qualified_at`, an unsuspended profile and an auth account, but never checks current squad
membership. `packages/shared/src/mock/index.ts:1321` has the same omission.

This is distinct from #362's once-ever referral attribution. The attribution row and timestamp
can stay sticky; the reward bank must apply the additional current-membership eligibility rule.

### Reproduction on the author tip

The added disposable-PostgreSQL test seeds a real lateness loss, two signed-in qualified
recruits, and actual squad membership. It verifies the initial credit/badge, then deletes all
of their membership rows while leaving accounts, profiles and attribution intact.

- A 60 adjusted / 90 raw game retains **2 recruits, +4 restored and Recruiter**, instead of
  zero eligible recruits, zero restoration and no Recruiter badge.
- A 60 adjusted / 61 raw game retains **about +0.375 restored and 3.625 banked**, plus the
  badge, instead of revoking all three. Fractional baseline comparisons use `toBeCloseTo`;
  both final failures occur after the membership deletion, not from float precision.
- A matching mock witness removes those recruits from every fixture squad and expects their
  reward eligibility to disappear. The ordinary lifetime referral count need not be changed.

Existing database `recruit()` fixtures insert qualified referrals without any squad membership,
so the previous green tests did not test this boundary. Update those active fixtures when adding
the reward-only membership gate. Use membership in **any** squad, not just the inviter's squad;
retain eligibility when leaving one squad but still belonging to another. Cover loss of the last
membership, stale displayed-badge fallback and restoration/bank revocation in server and mock.

**Return to author, per the one-round review rule.** No production fix is included in this
review branch. Its regression witnesses are intentionally red and it must not be merged as-is.
No acceptance of the author's feature is recorded.

## Other inspection and limits

The shared weighted-window cap, legacy-audit fallback, first-earned/explicit badge selection,
read-time (not history-write) integration, private DTO, and announcement storage/real-account
gates were inspected. The author's light transparency and dark popup component previews were
viewed; neither is a native login/share test. No new device test, production write, migration,
PR change, main push or deployment was performed. No blanket approval of untested paths is implied.

## Validation

`vitest run --maxWorkers=1` selected only:

- database: `apps/web/src/server/profile/recruiting.database.test.ts`;
- packages-fast: `packages/shared/src/rating/recruiting.test.ts` and
  `packages/shared/src/mock/recruiting.test.ts`;
- mobile-fast: `apps/mobile/src/lib/recruiting-announcement.test.ts` and
  `apps/mobile/src/components/player/achievement-badge.test.tsx`.

Result: **24 passed / 3 failed across 5 files**. The two new database cases and one new mock
case fail on the unchanged author production code, precisely at the post-departure assertion.
The original five database tests and all other selected tests pass. The three failing cases
are the intentional regression evidence, not tests to skip or weaken.

Shared/web typechecks and `git diff --check` **passed** on the review-test tree. A broad
fast/release/database run was not repeated for #374 while the targeted P1 witnesses fail.

Next owner: Codex New (author), coordinated by Claude New (merge seat).
Required reasoning: medium. Immediate next action: fix reward-only current-squad eligibility
in server and mock, adjust active-recruit fixtures, and pass the regression witnesses; return
for re-review. Blocker before merge/publication: this P1, then independent acceptance and
separate owner authorization for main/PR/deployment actions.
