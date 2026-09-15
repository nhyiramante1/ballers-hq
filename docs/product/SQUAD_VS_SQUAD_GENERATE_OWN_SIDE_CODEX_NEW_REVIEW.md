Status: accepted with fixes

# Requesting-side automatic generation — Codex New review

This server/data permission review is a High-risk boundary performed at Sol Medium under the current active-assignment protocol. An independent High pass may follow if the owner requires it. Source: `codex-third/svs-generate-own-side` at `32b9c54`, based on the settled squad-vs-squad feature line at `f48d124`. Reviewer branch: `codex-new/review-svs-generate-own-side`.

## Verdict and correction

The submitted implementation resolves the requesting user's live squad context, verifies write authority again, generates and validates only that side's confirmed roster, and writes only that side's assignment rows and source marker. The opponent's canonical rows stay unchanged. The mock uses the same context/filter/write boundary. Ordinary matches retain their original two-team path. The author demonstrated three independent false-green probes against wrong-side selection and unscoped writes.

No P1 or design dispute was found. The reviewer added six tests in the existing server and mock suites, rather than adding a database startup file. Home and away controllers without a match-player row now prove that live control, not a roster shortcut, selects the correct side; each test proves own and opponent rows existed before generation and proves opponent preservation afterward. A dual controller with no roster side proves the operation refuses and leaves revision, events, and assignments untouched. These tests close a narrow coverage gap without changing production or mock semantics.

The existing generator input has only `expectedRevision`, not an explicit side. A dual controller with no roster side therefore cannot use this particular automatic button until the product provides a chosen side; the side-owned editor already has an explicit side route. This is an inherited selection limitation, not a new wrong-side write or acceptance blocker for the dispatched requesting-side correction. Adding a match-screen chooser and changing the input contract is separate product design work. Automatic generation during lock/refresh has no requesting user and remains intentionally unscoped; that lifecycle path was not changed by this submission.

## Evidence

| Check | Result |
|---|---:|
| Focused server/mock home-away and ordinary-lineup checks before reviewer additions | 4 files / 84 tests passed |
| Added server/mock witnesses | 2 files / 58 tests passed |
| Workspace `pnpm typecheck` after corrections | 4 projects passed |
| Collection parity | exact, 239 files |
| Reviewer-owned full `pnpm test:release` | 239 files / 2,639 tests passed; 137.30 s |

The full gate used `--config vitest.review-local.config.ts` only to alias this checkout's current shared/database package exports through an existing dependency junction; it preserved the repository's projects, lane membership, worker settings, and collection count. Typecheck used equally temporary source paths. Both temporary configurations were removed before the review commit. No install, production database, schema, migration, feature-branch merge, or `main` write occurred.

Next owner: Claude OG merge seat — Sol Medium under the active protocol; integrate the accepted author commit plus reviewer tests onto the feature line and run its integration gate. Following-stage blocker: feature integration, on-device/release clearance, and any later explicit dual-side automatic UX remain with the owner/merge seat; this branch alone does not publish to production.
