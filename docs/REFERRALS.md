# Referral attribution — board #362

Branch: `codex-og/referral-codes`. Migration **0044 is owner-applied**, never run by the application.
No rewards, badge, rating restoration, email verification, or inactive-account cleanup is included.

## Rollout and behavior

- Before 0044, `/api/me/referral` returns `available: false`; the optional UI stays hidden. Existing profile queries/inserts retain their pre-0044 projection. Ship either side first; deploy the application and apply the complete migration transaction before using referrals.
- Authenticated GET lazily assigns a unique six-character code using Node crypto. A unique-index collision is retried. Already allocated codes are never changed.
- Authenticated POST accepts only a code; identity always comes from the session. Attribution is once per account, through seven days after `users.created_at`. Five guesses per account per 20 minutes, including malformed/unknown/self codes. Refusals commit their attempt counter.
- `/join?ref=ABC234` redirects to `/app/join?ref=ABC234`. Expo's `/join` route also handles `realballers://join?ref=ABC234`. A pending code is normalized and stored before signed-out entry routing, survives OAuth, and prefills setup or the profile's optional inviter field. It is only submitted after the user confirms. HTTPS links land in the web app; no new universal-link configuration is asserted.
- Onboarding remains usable if the optional referral endpoint is unavailable. Users can clear an invalid code and continue. A still-eligible account can also set its inviter from Profile/Account.
- A recruit qualifies once on any squad membership. A SQL trigger covers squad creation, public joins and invitation acceptance, not just one service path. Attribution after an existing join qualifies immediately. No email condition is consulted.
- `qualified_at` is sticky after leaving or joining further squads. Deleted accounts (no auth `accounts` row) and suspended profiles stop counting. Restoring a suspension makes its otherwise qualified recruit count again.
- Profile reads have no polling. The count is filtered at read time, so account deletion needs no referral cleanup job. Referral identity is never added to public player DTOs.

The per-profile row lock serializes attribution with join-trigger qualification. SQL helper functions are ordinary invoker functions, not elevated `SECURITY DEFINER` functions. Future migrations must preserve the trigger or explicitly replace all its join-path coverage.

## Owner-only growth queries

Run with the owner's existing database access after 0044. Do **not** expose this as a public endpoint or publish individual attribution. `accounts` uses EXISTS so multiple auth providers never multiply counts. Both referrer and recruit must still have an active account.

```sql
WITH qualified AS (
  SELECT r.*
  FROM referrals r
  JOIN profiles recruit ON recruit.user_id = r.referred_user_id
  JOIN profiles inviter ON inviter.user_id = r.referrer_user_id
  WHERE r.qualified_at IS NOT NULL
    AND recruit.suspended_at IS NULL AND inviter.suspended_at IS NULL
    AND EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = recruit.user_id)
    AND EXISTS (SELECT 1 FROM accounts a WHERE a.user_id = inviter.user_id)
)
SELECT count(*) AS total_qualified_recruits FROM qualified;
```

For per-referrer counts, use the same CTE and replace its final SELECT with:

```sql
SELECT p.user_id, p.display_name, p.referral_code,
       count(*) AS qualified_recruits
FROM qualified q JOIN profiles p ON p.user_id = q.referrer_user_id
GROUP BY p.user_id, p.display_name, p.referral_code
ORDER BY qualified_recruits DESC, p.user_id;
```

## Verification and review boundary

Focused tests cover real migration replay, code collisions and stability, self-attribution, rate-limit persistence/reset, age cutoff, once-only attribution/qualification, join-before-attribution, deleted/suspended users, pre-0044 legacy reads, mock parity, link redirect, and OAuth-prefill persistence.

`review/referral-ui/` contains generated **component previews**, not a live authentication/native E2E recording. Screenshots use the real React Native Web field/card at a 393 × 852 viewport, with a stub share glyph. They verify copy, wrapping, input height and row layout; they do not prove OAuth callbacks or native Share on a device.

Regenerate HTML using the optional `REFERRAL_REVIEW_DIR` environment variable while running `apps/mobile/src/components/referrals/referrals-ui.test.tsx` in the mobile-fast project.

Validated Oct 24:

- `vitest run --project=database apps/web/src/server/referrals/referrals.database.test.ts --project=packages-fast packages/db/src/day-rating-schema.test.ts packages/shared/src/referrals.test.ts --maxWorkers=2`: 3 files, 11 tests passed (only the focused referral database file).
- `vitest run --project=mobile-fast apps/mobile/src/lib/http-match-api.test.ts apps/mobile/src/lib/pending-referral-store.test.ts apps/mobile/src/components/referrals/referrals-ui.test.tsx --maxWorkers=2`: 3 files, 51 tests passed.
- `pnpm test:fast --maxWorkers=2`: 468 files, 4,153 tests passed. The final additional HTTP referral test was also verified in the focused 51-test run above.
- `pnpm --filter @campus-ball/shared typecheck`, `pnpm --filter @campus-ball/db typecheck`, `pnpm --filter @campus-ball/mobile typecheck`, `pnpm --filter @campus-ball/web typecheck`: all passed; mobile rechecked after the final invite-route launch guard.
- `git diff --check`: passed. Full release/database suites were not run. Origin/main re-fetched and still had no 0044.

The initial sandbox test attempt was blocked by a temporary-cache rename restriction; tests were rerun outside it. The first fast run exposed the expected additive-schema test updates; the corrected rerun above passed.

Next owner: Claude OG (independent review/release coordination). Required reasoning: high. Immediate next action: review schema/locking, attribution boundary and UI wiring; coordinate #363 against this seam. Blocker/approval: independent review, owner-applied 0044, and separate permission for main/PR/deployment actions. No production migration or deployment performed here.
