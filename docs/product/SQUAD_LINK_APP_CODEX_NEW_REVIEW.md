Status: accepted with fixes

# Squad-link app review

**Reviewer:** Codex New · **branch:** `codex-new/review-squad-link-app`  
**Author input:** `origin/claude-og/squad-link-app@3692f26`  
**Settled base:** `origin/release/19@82885f8`  
**Reasoning:** Sol Medium, per the active-assignment protocol.

## Outcome

Accepted after reviewer-owned P2 mock-parity and P3 link-normalization corrections. The production path keeps private,
archived, suspended and unknown non-member handles behind the same closed response; only a squad
returned by the viewer's member-only list can be named as “You're in”. Share remains limited to a
public, non-archived squad loaded from that same production list.

The link screen uses the deployed `listMySquads`, `searchSquads` and `joinSquad` routes only. The
reviewed diff adds no native dependency, server route, contract field, migration or production
assumption. Publication remains ordered behind the web half being live.

## Reviewer fix

The real server excludes suspended squads from both `listMySquads` and `searchSquads`; the mock did
not. That drift could make the demo name a suspended member squad or offer its public link even
though production would hide it. The mock now applies the server's suspension boundary to both
lookups, with direct regression witnesses in `mock/squads.test.ts`.

The mobile link resolver previously trimmed and lowercased a raw path but did not apply the canonical
handle normalization used by squad creation and the web resolver. A path such as `/s/Link United`
therefore opened on web but not in the app. `linkHandle` now delegates to `normalizeSquadHandle`,
with direct coverage for spaces and punctuation as well as case and padding.

## Boundary evidence

- **Private / archived / suspended / unknown:** production discovery returns no row, so all four
  reach the same `closed` state and copy. The screen never renders the requested handle there.
- **Member exception:** identity comes only from `listMySquads`; an existing member may open their
  own squad, including a private one, without learning anything new.
- **Exact handle:** substring search results are post-filtered to the normalized handle, preventing
  a short or partial link from opening a different public squad.
- **Share eligibility:** public plus non-archived is checked in the screen, while the production
  member list has already removed suspended squads. Private and archived witnesses render no share
  control.
- **Sign-in return:** the link pushes `/sign-in`; successful sign-in uses the existing back-stack
  landing and returns to the link. The previously documented top-level signed-out universal-link
  limitation is unchanged and is not presented as solved here.
- **Screenshots:** invite, join, member and closed states were inspected. The closed image is a
  content-height capture rather than the evidence doc's claimed full 390 × 844 viewport; its visible
  privacy copy is correct, but the evidence description should not call all four full-height captures.

## Build 19 compatibility

The settled `release/19` dependency worktree recomputes the iOS fingerprint as
`ab3869727b5e605fa7593423f79b20e88b486b4b`. Every review-tree change is TypeScript, tests,
documentation or PNG evidence; no fingerprint input, package manifest, lockfile, native directory,
plugin or application configuration changed. A fingerprint invocation through cross-worktree
dependency junctions was rejected as evidence because Expo hashes the changed resolved autolinking
paths; it does not represent a native change in this tree.

## Validation

- Initial focused squad-link plus mock parity: **4 files / 54 tests passed**. After the dispatch
  correction, the directly affected link, screen and shared-normalizer checks passed **3 files / 60 tests**.
- Collection parity: **260 files**, exact.
- Final post-correction reviewer-owned release run: **260 files / 2,844 tests passed** in **141.58 s**.
- Shared, database, web and mobile TypeScript checks: passed. The clean web worktree first generated
  its local Next route types with `next typegen`; no build ran. The final correction was followed by
  a clean mobile compiler check. The literal root `pnpm typecheck` retry did not enter compilation
  because pnpm correctly refused to mutate a dependency junction outside this worktree; it is not
  counted as validation.
- `git diff --check`: clean.
- One earlier dependency-junction attempt collected 105 files as zero-test module-resolution
  failures and is explicitly invalid, excluded from release evidence, and not described as a gate.

No feature-line, `release/19` or `main` merge, build, deployment, update publication, migration,
dependency install or production write was performed.

Next owner: merge seat designated by Claude OG. Required reasoning: Sol Medium. Immediate next action:
merge this accepted review to `release/19` only after the web half is live, then forward-merge to the
feature line. Following-stage blocker: web deployment/order and the owner's EAS-update authorization.
