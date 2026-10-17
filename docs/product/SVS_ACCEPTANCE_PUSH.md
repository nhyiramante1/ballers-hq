# #259 Squad acceptance announcement

Status: submitted. Author: Codex New. Branch: `codex-new/svs-away-accept-push`.
Base: `origin/main` at `d5297952` (application candidate `a41b7962` plus board/work-plan updates).

`acceptSquadMatch` now calls `notifySquadMatchAccepted` after its acceptance transaction commits, independently of whether the match locks. The existing row lock and response guard reject repeated acceptance. The private transaction result carries the publication decision and announcement scope, so a first organizer-side acceptance cannot announce an unplayable draft, and a second concurrent acceptance cannot infer scope from an already-updated row.

Audience rules:

- Ordinary challenge: away membership minus current home membership and the acceptor. This deliberately excludes the overlap from acceptance traffic.
- Neutral organizer draft: wait for the second side's acceptance, then announce the union of both squads once, minus the final acceptor. Deduplication means an overlapping member gets one copy. Neither side can RSVP to a draft.
- An already-published call that later gains an organizer keeps the away-only rule. Its pre-write status is captured under the transaction lock; checking only the current organizer ID would re-announce home members.
- A fixture with carried acceptances cannot be accepted again and does not get an announcement from this path. Competition creation itself is unchanged.

The helper follows `bestEffort`, `sendFixtureAware`, and `sendMatchNotification` with `category: match_calls`, `matchId`, the normal “New ball called” copy, and the match slug. Master/category preferences, device mode routing, legacy device handling, and token retirement remain in the existing delivery layer. A neutral organizer is not added to the membership audience. Fact lookup or delivery failure cannot undo the committed acceptance. Delivery remains best effort with no durable outbox/retry mechanism; the implementation guarantees one service invocation for a successful publishing acceptance, not exactly-once transport delivery.

## Verification

- Focused real disposable database tests: **3 files / 81 tests passed**, 23.32 seconds:
  `pnpm exec vitest run --project=database apps/web/src/server/push/match-events.database.test.ts apps/web/src/server/match/create.database.test.ts apps/web/src/server/match/organizer-handover.database.test.ts`.
- Added cases exercise ordinary away-only membership, overlap/actor exclusions, category/master opt-out, post-commit observation, still-filling acceptance, retry refusal, both organizer acceptance orders, organizer handover, carried acceptance, rejected transactions, APNs failure, missing opponent/incomplete acceptance and lookup failure.
- `pnpm --filter @campus-ball/web typecheck`: passed, including Next route type generation.
- `git diff --check`: passed. Isolated dependencies installed offline from the unchanged lockfile. No shared node_modules links modified.
- Only production service/notifier logic and tests changed, plus this evidence document. No app/contract/schema/native/dependency changes. No UI changed, so no screenshots apply.
- The requested `node_modules/next/dist/docs` guide directory was absent in the installed Next 16.3 package. Read its bundled README and official data-security guide as fallback; this change uses existing server service patterns and adds no framework API.

Tests use injected senders; no real APNs messages, production data or deployment were exercised. No dedicated concurrent PostgreSQL stress test was added: concurrency protection relies on the existing locked acceptance transaction, and the publication/scope decisions are now returned from inside it. The integration seat retains the final exact-tree gate.

## Out-of-scope reach observations

There is still no “the away squad accepted” notification to the host/home controllers; requested to flag, not build. Creation-time fan-out is unchanged: the inspected `createSquadMatch` path calls the controller invitation notifier rather than `notifyMatchCreated`; any separate home-member creation-announcement gap needs its own scope. This patch honors the explicit exclusion of all current home members from ordinary acceptance traffic.

Next owner: Claude New, high reasoning. Immediate next action: review and integrate with #256–#258, then run the exact-tree integration gate. Reviewer fixes P2/P3 directly, returning only P1. Main push and Vercel deployment still require separate owner confirmation. No EAS update or native fingerprint is needed for this server-only slice.
