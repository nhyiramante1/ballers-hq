Status: accepted with fixes

# CV-187 slice 2 — independent correction/dispute review

This is a High-risk server/data/permission review performed at Sol Medium because the owner-approved ACTIVE ASSIGNMENTS protocol fixes this seat at Medium. Source: `codex-og/cv-187-slice-2-dispute` at `caf15ee`, based on settled feature `f48d124`; reviewer branch: `codex-new/review-cv-187-slice-2`. The accepted match-results design on `codex-third/cv-187-match-results-design` at `1f16d8d` governs the two 72-hour windows, revisioned side writes, audit, and visibility.

## Verdict

Accepted with two reviewer fixes, no P1 or design disagreement. OG's correction replaces the canonical value, preserves an active dispute, increments one revision, and restarts the challenge window without extending the fixed report window. Away dispute and withdrawal use the match-row lock, current side authority, half-open challenge deadline, and same optimistic revision. Refused actions roll back row and audit effects. Server and mock capabilities keep home report/correction distinct from away dispute/withdrawal. The composed screen renders both chairs from server-stated permissions. The public match poster carries no result field; record/head-to-head and outsider squad-profile projection remain later slices.

1. **Live disputed copy, both chairs.** The submitted screen inferred whether an active dispute could still be withdrawn from `canWithdrawResultDispute`, which only away controllers possess. A home controller therefore read an in-window dispute as permanently closed. The reviewer added a viewer-independent, optional/default-false `disputeWindowOpen` fact to the result projection in server and mock, and made the screen copy consume it. Home and away now see the live deadline wording; after close both see the permanent-dispute wording. This does not grant any write or change stored result state.
2. **Committed notification recipients.** The submitted post-commit effect queried controller roles again, whereas the accepted design requires recipient IDs captured from the serialized decision. The reviewer snapshots active away controllers for report/correction and the home host/controllers for dispute/withdrawal inside each transaction, excludes the actor, and passes those IDs to best-effort post-commit delivery. Push device eligibility remains evaluated at delivery, and a send failure still cannot roll back the result.

## Evidence and false-green checks

| Check | Result |
|---|---:|
| Clean focused result, mock, and composed-chair tests | 3 files / 44 tests passed |
| Workspace `pnpm typecheck` | 4 projects passed |
| Exact collection parity | 242 files |
| Reviewer-owned full `pnpm test:release` | 242 files / 2,646 tests passed; 128.71 s |
| `git diff --check` | clean |

The home-chair test explicitly proves that a live disputed report offers no away withdrawal action but still says withdrawal is possible before close. Server and mock checks prove `disputeWindowOpen` flips at the exact challenge deadline. Two database witnesses demote a recipient after the transaction commits and before delivery; the captured recipient still receives the committed event. Reviewer mutation probes each ran alone and were restored: reverting the copy to the away-only capability made the home-chair witness fail; re-querying controller roles after commit made both snapshot witnesses fail. OG's seven independently restored source mutations remain documented in its evidence, including dispute preservation, deadline, side authority, revision conflict, and mock/screen false defaults.

The gate used `--config vitest.review-local.config.ts` solely to resolve current workspace package exports through an existing dependency junction. It inherits the repository's projects, collection, lane/worker settings, and test environment. Typecheck used temporary source paths for the same checkout-local reason. Both temporary configurations were removed before this commit. No install, production database, schema/migration/snapshot, feature-line merge, Vercel preview, Build-18 file, or `main` write occurred.

Next owner: Claude OG merge seat — Sol Medium under the active protocol; integrate the accepted source plus reviewer correction on `feature/squad-vs-squad` and run the merge gate. Following-stage blocker: owner on-device/release clearance remains required before `main`, deployment, or production data; slice 3 records and slice 4 surfaces are separate assignments.
