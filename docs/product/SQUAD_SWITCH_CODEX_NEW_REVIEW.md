Status: accepted with fixes

# Squad-switch hotfix — Codex New review

## Scope and verdict

- Author hotfix: `feature/matchday` commit `6381dc9e` (also published as `claude-og/squad-switch-fix`)
- Settled review base: the hotfix commit itself, whose parent already contains the independently accepted launch hold and the owner-directed hint polish
- Review branch: `codex-new/review-squad-switch`
- Verdict: accepted with one reviewer-owned P2 reliability correction. There is no P1, product-design disagreement, native, schema, migration, dependency, production, build, or deployment change.

The hotfix directly addresses both owner reports. `Screen.scrollResetKey` remounts the owned scroll view when the selected squad or squad subview changes, so a shorter roster starts at the top. `membersFor` identifies the roster currently held in memory; after a selection changes, the old players are suppressed and the Members view shows a bounded loading state until the new roster arrives. Match summaries and viewer identity still begin in parallel, while per-match detail work no longer delays the roster.

This was a `Sol · medium` board review under the owner-approved protocol. The scroll-container and asynchronous state boundaries are the risk-bearing portions; the independent gate and mutations below were used in place of raising the profile.

## Reviewer fix

The new parallel load started `listMatches()` and `me()` before awaiting `listSquadMembers()`. If roster loading rejected first and either already-started request also rejected, the function left the second rejection unobserved because it exited through the roster error path before awaiting the combined promise. The review now starts those two requests with `Promise.allSettled`, then rethrows either recorded failure through the existing screen error handling after the roster succeeds. Parallelism and the roster-first render remain unchanged; a failed roster can no longer leave a detached rejected promise.

## Reproduction and visual evidence

- [Home-chair switch, dark, 390 px](../assets/squad-switch-review/home-chair-dark-390.png)
- [Home-chair switch, light, 390 px](../assets/squad-switch-review/home-chair-light-390.png)
- [Away-chair switch, dark, 390 px](../assets/squad-switch-review/away-chair-dark-390.png)
- [Away-chair switch, light, 390 px](../assets/squad-switch-review/away-chair-light-390.png)

At 390 × 844, the home-chair fixture switched from Riverside FC's 14-person roster to Eastside United's 6-person roster after the long list had been scrolled to offset **1,881 px**. The replacement scroll view measured offset **0 px** and showed only the six selected-squad members. The away-chair fixture used Knollcrest United's owner, repeated the same long-list switch from **1,881 px**, and landed at **0 px** with its eight-person roster. Neither theme showed a blank page, clipped header, or previous-squad player.

The requested owner-directed polish was also inspected in this pass. The squad hint's filled `Got it` pill fits at 390 px in both themes, the revised conditional-RSVP wording and drawing agree with the lock rule, and the centred/shortened pending-invite action is covered by its focused composition test. The launch hold was already independently accepted at `1f69fbd9`; its runtime and budget suites remain green here.

Temporary demo dependency, Metro-resolution, and away-viewer seams were restored before validation and are absent from the review diff.

## False-green and mutation evidence

- Removing the keyed `ScrollView` made the scroll-reset witness fail (`expected a:members`, received `null`): **1 failed, 19 passed**. Restored.
- Disabling the `membersFor` mismatch made the composed screen render Marcus Hale and every other previous-roster player under the new selection: **1 failed, 3 passed**. Restored.
- The focused static screen witness proves composition rather than native scrolling; the measured browser reproduction above independently exercised the actual long-to-short scroll container and both selected rosters.
- The reviewer correction uses a non-rejecting aggregate while roster loading is in flight, then explicitly rethrows the first recorded API failure. No API error is converted into success and the existing error screen remains the consumer.

## Validation

- Focused squad hotfix, launch hold, and hint/dialog polish: **8/8 files, 63/63 tests passed**.
- Mobile typecheck: passed.
- Collection parity: **321 files**, passed.
- Single full release gate: **321/321 files and 3,332/3,332 tests passed** in 161.53 seconds. It was not rerun.
- `git diff --check`: passed before the final gate.

## Release boundary

The changed runtime source is JavaScript/TypeScript only. Build 20's native fingerprint remains `0b4273df…`; no native package or app configuration changed. Claude OG may merge this accepted review branch as the post-merge follow-up. No author correction round is required.

Next owner: Claude OG — Sol Medium merge seat; integrate the accepted review branch. Following-stage blocker: publishing any live update remains owner-only.
