# #320 OG badge: self check-in recovery and reveal

Scope follows the owner's revised rule in the card's 20:20 comment: a founding member earns OG through a real self check-in route only. Vouches and host additions do not award it. The existing server check-in stamp remains unchanged and set-once; undo never removes it.

The private profile read now self-heals an unstamped founder from a past attendance.present/attendance.late event carrying route location evidence (numeric distanceM and accuracyM field). A single conditional UPDATE with an indexed events.user_id EXISTS guard makes recovery idempotent. Public player reads never heal. An ordinary present/late attendance row, vouch, host addition, other user's event or future event does not qualify. The configured FOUNDING_MEMBER_CUTOFF still controls eligibility; no environment change is included.

Automatic arrival reads the authoritative profile before acting. A founder without the stamp receives a local notification: "You're at {venue}. Tap to check in and claim your OG badge." The typed internal notification destination opens the check-in screen. Existing badge holders and non-founders retain automatic check-in. If eligibility cannot load, no silent check-in occurs. Existing per-app-open attempt ledger limits duplicate scans. Native notification permissions remain under the app's existing registration flow; this runtime does not request permissions.

Home and organiser Fixtures consume the profile they already load, and present the existing themed reveal when its server stamp differs from the account-scoped stored marker. Check-in and Home share a claim-before-I/O guard so racing loads cannot show two reveals. The return action now says Back to app. Mock state stores explicit self-check-in provenance rather than inferring it from attendance.

Validation:
- Focused run: 14 files, 145 tests passed. Files: web player/og-self-heal.database, player/update.database, player/service; match/check-in.database, match/attendance.database; shared mock/og-badge; mobile automatic-check-in-runtime, use-home-og-reveal, automatic-check-in, notification-navigation, present-og-reveal, og-reveal, og-reveal-store, screen-tests/reachability (all .test.ts/.test.tsx).
- Additional final automatic runtime run: 4 tests passed, including the new offline eligibility case (three overlap the focused run).
- Fast suite: 442 files / 3,932 tests passed: node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast.
- Shared/mobile/web typechecks passed using node node_modules/typescript/bin/tsc --noEmit -p <package>/tsconfig.json; Next typegen passed.
- Actual Expo web app, fictional self-healed profile, 393 x 900 light/dark: Home opened the reveal, stored its marker, and returning to Home did not repeat it. Four screenshots and app-validation.json under assets/og-badge. No page errors or horizontal overflow. Preview-only Metro/provider/dev-fixture changes removed.

No production writes, schema migration, environment update or live activation. Device notification delivery was tested through native API seams, not on a physical device. This branch starts at e8f00c24; #321 is a separate attendance feature branch, so the owner can review/merge in either order with the usual conflict check.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review codex-og/og-badge-every-arrival, run the merge gate, and check local notification delivery on device. Blocker or approval: separate confirmation for main merge/live rollout and any production correction; the cutoff remains an owner-controlled environment setting.
