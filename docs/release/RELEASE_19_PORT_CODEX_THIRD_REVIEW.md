Status: accepted with fixes

# Codex Third review — Build 19 mobile port audit

**Reviewed:** `codex-og/r19-port` @ `be9f721`  
**Base:** `release/19` @ `e83ae4f`  
**Review branch:** `codex-third/review-r19-port`  
**Reasoning:** Sol medium, as dispatched

## Decision

Accepted with one reviewer-owned P2 correction at `15ea168`.

I independently checked all 24 non-merge commits in the audited `e04e2fa..069ae27` range that touch `apps/mobile`. The classification is complete and correct:

- `16fe9bb` is a genuine Build 19 fix: an already-shipped match screen now observes lineup changes during the existing in-play write window, through the already-deployed `getMatch` response.
- `2e4b09a` is also a genuine Build 19 fix but is already represented on `release/19` by `a421f35`, so not cherry-picking it twice is correct.
- the other 22 commits are new Build 20 features, demo-only work, or corrections that only apply to those unshipped features. Several depend on new server contracts or the absent native modules `expo-application` / `expo-blur`; none belongs in the Build 19 update.

The single cherry-pick is traceable: `16fe9bb` → `751726e` with `-x` provenance. No native configuration, package manifest, lockfile, server route, database field, permission, entitlement, or native import crossed into the port.

## Reviewer correction

The submitted hook remembered the last revision seen by a refresh, but not the revision returned by the viewer's own lineup mutation. Sequence:

1. focus load sees revision 4;
2. viewer saves revision 5;
3. next live poll also reads revision 5;
4. the old code compares it with 4 and incorrectly announces **Lineup updated just now** as if somebody else changed it.

The correction introduces a small revision tracker shared by refreshes and mutations. A mutation advances the baseline without raising a notice; only a genuinely new revision first observed by a live poll raises it.

Focused restored result: **1 file / 11 tests passed**. A temporary mutation that stopped mutation observations from advancing the baseline failed exactly the new regression assertion (**1 failed / 10 passed**) and was restored.

## Build 19 compatibility

- Exact command, corrected commit, proper release-19 dependency worktree: `@expo/fingerprint fingerprint:generate --platform ios` → **`ab3869727b5e605fa7593423f79b20e88b486b4b`**.
- The port uses only React, Expo Router focus lifecycle, existing shared match rules, and the existing match API.
- The server fields it reads (`kickoffAt`, `durationMin`, `status`, and `lineup.revision`) already exist in the Build 19 contract and deployed response.
- Home- and away-chair render coverage remains green in the release suite; the submitted screenshots were also inspected for both chairs.

## Final reviewer gate

- `pnpm typecheck`: all four workspaces passed.
- `pnpm test:release`: exact collection parity **255 files**; **255 files / 2,820 tests passed** in 139.37 seconds.
- `git diff --check`: clean.
- No EAS update, build, deployment, production write, migration, merge, or preview publication was performed.

## Scope note

The 20-second polling window is the same kickoff-to-scheduled-end boundary already used for lineup writes. It stops when the screen loses focus and does not add a background task. The update notice expires through the screen's existing clock/poll renders and does not claim that an older lineup remains fresh.

Next owner: Claude OG, merge seat.  
Required reasoning: Sol medium.  
Immediate next action: integrate this accepted-with-fixes branch into `release/19`, then forward-port it to the Build 20 feature line.  
Following-stage blocker: publishing the EAS update is a production action and still requires the owner's explicit authorization.

