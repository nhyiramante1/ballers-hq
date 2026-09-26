Status: submitted — ready for Codex Third review.

# Build 19 mobile port audit

Audited range: `e04e2fa..origin/main@069ae27`, non-merge commits touching `apps/mobile`.

The current range contains **24 commits**, not the 29 stated on the assignment board. This audit
classifies every commit Git reports for the requested range; the discrepancy is recorded so five
nonexistent rows are not inferred.

| Commit | Decision | Reason |
|---|---|---|
| `b1be364` | build 20 | Introduces the CV-181 client update-gate feature and `expo-application`, a native module absent from build 19. |
| `9f8008e` | build 20 | Completes the new update-gate feature and depends on the build-version foundation that build 19 cannot load. |
| `8ec097f` | build 20 | Redesigns the unshipped CV-181 update-gate feature rather than repairing behavior already on build 19. |
| `1f74106` | build 20 | Adds the shared alert-dialog presentation for the unshipped update-gate feature. |
| `785fed4` | build 20 | Adds `expo-blur`, a native module absent from build 19, to the update-gate dialog. |
| `57deedf` | build 20 | Tests the platform height of the unshipped update-gate dialog; it has no independent build-19 behavior. |
| `a3abf96` | build 20 | Repairs the unshipped update-gate dialog and therefore cannot benefit a build-19 screen. |
| `1d9f58a` | build 20 | Pins material behavior in the unshipped dialog and depends on its `expo-blur` implementation. |
| `16fe9bb` | port | Repairs an existing match screen that otherwise stays stale during live lineup changes; JavaScript-only and uses existing match reads. |
| `9410c4f` | build 20 | Adds the bench feature to the editor and match screen. |
| `bb48c45` | build 20 | Changes fictional demo faces and bench data only. |
| `0586e51` | build 20 | Repairs lineup preservation in the new bench-aware editor and adds demo assets; the bench is deliberately deferred. |
| `d9d18fd` | build 20 | Adds the neutral-organiser contract surface and depends on server fields build 19 did not ship. |
| `1e5d939` | build 20 | Adds pitch-clash contract facts for the organiser feature and depends on new server response fields. |
| `c3e18f8` | build 20 | Adds a demo-only preview for the update dialogs. |
| `7a52d70` | build 20 | Repairs organiser authority/deletion behavior in a feature build 19 does not expose. |
| `2e4b09a` | port (already ported) | Repairs the shipped tab-bar clearance defect; already present on `release/19` as `a421f35`, so this branch leaves `screen.tsx` untouched. |
| `bd2cca3` | build 20 | Repairs organiser result-dispute ownership, which depends on the organiser feature. |
| `3284a11` | build 20 | Adds the feedback feature and a server route rather than repairing existing build-19 behavior. |
| `05d3f7d` | build 20 | Repairs organiser result-side context, which depends on the organiser feature. |
| `8277d33` | build 20 | Adds the organiser arrange screen and pitch-clash nudge. |
| `55d4b4f` | build 20 | Adds a demo-only organiser entry point and copy changes tied to that unshipped screen. |
| `d5fa60a` | build 20 | Adds squad-match forfeits, a new feature. |
| `869b1bd` | build 20 | Repairs choices on the unshipped organiser arrange screen and depends on server-side organiser rules. |

## Ported commits

- `16fe9bb` → `751726e` via `git cherry-pick -x`.
- `2e4b09a` was already represented by `a421f35` on `release/19` and was not picked again.

## Evidence

- Focused restored check: `apps/mobile/src/view-models/live-match.test.ts`, **1 file / 9 tests
  passed**.
- Mutation: replacing the in-play `LIVE_REFRESH_MS` result with `null` failed the intended test
  (`expected null to be 20000`); the mutation was reverted before the restored check and gate.
- Home-chair web demo:
  [`evidence/r19-live-match-home.png`](evidence/r19-live-match-home.png) shows Riverside as the
  viewer's side, the private opponent sheet, and a valid rendered lineup.
- Away-chair web demo:
  [`evidence/r19-live-match-away.png`](evidence/r19-live-match-away.png) shows Knollcrest as the
  viewer's side, the shared two-squad sheet, and a valid rendered lineup. The temporary fixture-only
  viewer override used to capture this chair was reverted; `match-api-provider.tsx` has no diff.
- `pnpm typecheck`: all four workspaces passed.
- Single `pnpm test:release`: collection parity **255 files**; **255 files / 2,818 tests passed** in
  156.93 seconds.
- `@expo/fingerprint fingerprint:generate --platform ios` for `apps/mobile`:
  **`ab3869727b5e605fa7593423f79b20e88b486b4b`**, exactly the Build 19 fingerprint.
