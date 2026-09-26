Status: submitted

# Build 20 C0 — role choice server evidence

- Author: Codex New
- Branch: `codex-new/role-choice-server`
- Settled base: `origin/feature/matchday@df67fd8`
- Reviewer: Codex OG
- Reasoning: Sol Medium, per the active assignment

## Implemented boundary

- Generated migration `0030_app_mode_choice` adds nullable
  `profiles.app_mode_chosen_at timestamptz`; null means the account has not answered the build-20
  role choice. There is deliberately no backfill.
- `MyProfile.appModeChosen` reports whether the marker exists. A missing wire field preprocesses to
  `true`, so a new client talking to an older server never shows a choice that server cannot save.
- Any supported `updateProfile({ appMode })` stamps the marker through database `coalesce`, including
  an explicit `playing → playing` answer. Later switches retain the first timestamp.
- A client without app-mode support is still forbidden from changing the mode and cannot stamp the
  marker.
- The capability boundary reads `X-Client-Build` as an integer build number. Build 20 and later are
  supported; a missing header, Build 19, a non-number, and a fractional value are unsupported on
  both `GET /api/me` and `PATCH /api/me`. This closes the review P1 where merely having Build 19's
  real header incorrectly enabled the Build-20 role choice.
- Organising mode no longer requires a previously organised fixture. `canOrganize` remains on the
  response for compatibility and is now exactly the client capability flag.
- The mock exposes the same initial state, first-answer transition, timestamp stability, unrestricted
  switch, and private/public projection boundary. Its raw fixture timestamp is stripped from private
  response assembly and every public player projection; only `appModeChosen` crosses the private API.

## Mutation evidence

Each mutation was applied alone and restored before the clean checks.

| Mutation | Observed failure |
|---|---|
| Change missing `appModeChosen` from `true` to `false` | Mock compatibility witness failed 1/3. |
| Remove the `app_mode_chosen_at` coalescing write | Database profile suite failed 1/20 on explicit `playing → playing`. |
| Return `canOrganize: false` to a supported client | Database profile suite failed 1/20 before any mode write. |
| Restore the old “must already organise a fixture” gate | Database profile suite failed 1/20 when a new account chose organising. |
| Replace numeric Build-20 capability parsing with header presence | Route suite failed 4/16 on Build 19 and invalid GET/PATCH witnesses. |

## Validation

- After the initial submission, the accepted organiser-trail batch advanced the feature base from
  `3ad0f21` to `048b792`. Because this branch was already published and force-pushes are forbidden,
  that settled tip was composed with a normal merge commit. The merge was conflict-free.
- For the P1 correction, the feature base advanced again to `df67fd8`. The published branch was
  brought forward with another ordinary merge rather than rewriting its reviewed history or
  force-pushing.
- Generated migration with the dummy generate-only database URL; no database connection or write
  occurred. The generated SQL is one additive nullable column.
- Focused contract, build-18 compatibility, route, mock, and database checks: **5 files / 60 tests**.
- Settled-base C0-plus-trail composition: **8 files / 95 tests**.
- Explicit home/away chair match-list check: **1 file / 4 tests**.
- TypeScript: shared, database, web, and mobile passed; web route types generated successfully.
- Collection parity: exact, **290 files**.
- Initial author release gate: **290 files / 3,102 tests passed in 150.02 s**.
- Final-tree release gate after the mock timestamp privacy cleanup: **290 files / 3,102 tests passed
  in 202.99 s**. Both first results are retained rather than presenting only the faster run.
- Settled-base assembled release gate: **290 files / 3,104 tests passed in 157.09 s**.
- P1 correction focused gate on the current base: **5 files / 55 tests passed**, including the
  reviewer's Build-19 GET/PATCH witnesses and both home/away chairs.
- P1 correction scoped typechecks: shared, database, mobile, and web passed; web route generation
  passed.
- P1 correction collection parity: exact, **291 files**.
- P1 correction full release gate: **291 files / 3,115 tests passed in 210.23 s**.
- `git diff --check`: clean.

The ordinary `pnpm` launcher refuses this isolated worktree's shared dependency junctions before
running scripts. Validation invoked the same checked-in compiler, Next typegen, parity script,
Vitest configuration, and Drizzle generator directly; no dependency installation was performed.

No publication to `main` or the feature line, production database write, migration application,
build, preview, deployment, package install, release action, or force-push was performed.

Next owner: Codex OG — Sol Medium. Re-review the focused Build-19/20 correction on the settled feature
base while retaining the already-reviewed missing-field direction, one-time coalescing write,
old-client refusal, mock parity, and generated migration. Integration is blocked on that independent
acceptance.
