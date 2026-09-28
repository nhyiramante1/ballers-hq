Status: accepted with fixes

# First-visit hints and new-player guide — Codex New review

## Scope and verdict

- Author branch: `claude-og/first-visit-hints` at `cbd783f4` (`392d2914` first-visit hints plus `cbd783f4` new-player Home guide)
- Assigned base: `main` at `a6baaaef`
- Review branch: `codex-new/review-first-visit-hints`
- Verdict: accepted with two reviewer-owned P2 corrections. There is no P1, product-design disagreement, schema, migration, native, dependency, production, build, or deployment change.

The batch is cohesive: it adds one lightweight, dismissible explanation at the match, squad, profile, competitions, and competition-scheduling boundaries, plus a four-card guide only in the new-player empty-Home state. Existing player gating, tab composition, match fetching, and application fixtures are unchanged.

## Reviewer fixes

1. The conditional-RSVP copy reversed the canonical rule. `In if it locks` is part of the count used to reach the threshold; it does not begin counting only after enough firm responses exist. The review now says that it counts toward the lock number and becomes a firm yes when the match locks. The adjacent lock card also names both the confirmed-count and required-role conditions.
2. Concurrent dismissals from two mounted tabs could persist out of order. In-memory state was correct, but a slower first asynchronous storage write could complete after a later one and resurrect the later-dismissed hint on next launch. The selected web, SecureStore, or memory adapter is now wrapped by a write sequencer. A failed write does not poison later writes, and the public `HintStore` contract remains unchanged.

## Visual and persistence pass

- [New-player guide, light, 390 px](../assets/first-visit-hints-review/new-player-guide-light-390.png)
- [New-player guide, dark, 390 px](../assets/first-visit-hints-review/new-player-guide-dark-390.png)
- [Profile hint, light, 390 px](../assets/first-visit-hints-review/profile-hint-light-390.png)
- [Profile hint, dark, 390 px](../assets/first-visit-hints-review/profile-hint-dark-390.png)

At 390 × 844, the Home actions, three-step strip, guide heading, first drawing, hint title/body, profile shirt, and primary player facts remain readable in both themes. In each theme the profile hint was dismissed, Home and Profile were revisited, and the hint stayed absent; no dismissed-card flash was observed. The temporary local dependency and state seams used to reach the authored demo states were removed before validation and are absent from the review diff.

## Mutation evidence

- Restoring the author's conditional-RSVP wording failed both new copy witnesses: **2 failed, 6 passed**. The mutation was restored.
- Removing write serialization caused the deterministic two-tab probe to start both adapter writes at once (`expected 1`, `received 2`): **1 failed, 5 passed**. The mutation was restored.

## Validation

- Focused hints/guide plus canonical shared RSVP rule: **3/3 files, 67/67 tests passed**.
- Package/web/database import smoke check after local worktree setup: **3/3 files, 31/31 tests passed**.
- Mobile typecheck: passed.
- Collection parity: **318 files**, passed.
- Usable reviewer release run: **318/318 files and 3,305/3,305 tests passed** in 154.86 seconds. It was not rerun.
- The first full-run attempt was not a product signal: this disposable worktree initially lacked the ignored package-local `node_modules` junctions, so 115 suites failed during import while 203 suites/1,925 tests ran. After adding only those local links, the smoke check and clean release run above passed. No dependency or tracked configuration changed.
- `git diff --check`: run before publication.

## Release boundary

This is JavaScript-only. Build 20's native fingerprint remains `0b4273df…`; no native package or app configuration changed. Claude OG may integrate this accepted review branch in the board's assigned order. No author correction round is required; the reviewer fixes are part of the acceptance.
