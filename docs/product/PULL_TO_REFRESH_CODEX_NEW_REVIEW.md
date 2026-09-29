Status: accepted with fixes

# Deliberate pull-to-refresh — Codex New review

## Scope and verdict

- Author commits: `dcc9d10f` and `5696b936`
- Settled review base: accepted `feature/matchday` integration at `c20d52fe`
- Review branch: `codex-new/review-pull-to-refresh`
- Verdict: accepted with reviewer-owned behavioral coverage and a callback-contract correction. No P1, design disagreement, native, schema, migration, dependency, production, build, or deployment change was found.

The settled base matters: the authored commits predate the accepted squad-pitches server integration, and their literal historical tree no longer typechecks because it contains only the new `MatchApi` contract, not the accepted adapter implementation. This review therefore merges the first accepted integration that closes that pre-existing gap. It deliberately does not merge the later Drop-a-pin app work, which has its own assigned review.

## iOS release semantics

React Native reports content pulled below the top as a negative `contentOffset.y`. The implementation classifies that value continuously for copy, but starts work only from `onScrollEndDrag` when the released offset is at or beyond `-130`. A small downward swipe remains idle through `-12`, a longer pull says `Pull further to refresh`, and crossing the deliberate threshold says `Release to refresh`.

The no-double-fire boundary is sound. `busy.current` is set synchronously in the drag-end handler, before the refresh is placed on the promise queue. A second drag-end event in that interval returns immediately. The lock remains set until the returned refresh promise settles, including rejection, and is then released for a later deliberate pull. Both call sites (`useMatches.refresh` on Home and the Squad `load`) are asynchronous. The reviewer tightened the hook parameter from an unconstrained return value to `Promise<unknown>` so a future fire-and-forget callback cannot silently release the lock before its work ends.

Web cannot create native iOS overscroll, so a web-demo gesture or screenshot would be false evidence for this interaction. The review instead covers the transient indicator's exact copy, polite live-region announcement, and zero-space idle state as component behavior. The composed `Screen` witness proves the handlers reach the native `ScrollView`; the hook witness drives native-shaped drag-end events directly.

## Reviewer fixes

The submitted tests proved only the pure threshold classifier. The review adds:

- a deferred refresh witness proving two qualifying releases start exactly one request while it is pending and that a later release works after settlement;
- exact indicator-copy checks for pulling, armed, and refreshing states;
- the idle boundary proving the indicator reserves no space at rest;
- the asynchronous callback type described above.

These fixes preserve the chosen 130-point threshold, screen scope, runner configuration, and production behavior.

## Chair and false-green checks

Home/away chair identity is not a branch in this control: pulling invokes the same viewer-bound Home or Squad loader and introduces no match-side, opponent, roster-authority, or projection logic. The applicable two-surface boundary is Home versus Squad; both pass their existing loaders through the same hook, and the full gate exercises the existing home/away data projections beneath those loaders.

Mutation evidence: removing the `busy.current` guard caused the new deferred witness to fail with **2 refresh calls instead of 1**. The mutation was restored before validation. The callback contract also prevents a type-level false green in which a void callback starts asynchronous work that the hook cannot await.

## Validation

- Focused hook, indicator, and `Screen` tests: **3/3 files, 25/25 tests passed**.
- Mobile typecheck: passed.
- Repository typecheck: passed across all four workspace packages.
- Collection parity: **331 files**, passed.
- Single full release gate: **331/331 files and 3,371/3,371 tests passed** in 215.52 seconds. It was not rerun.
- `git diff --check`: passed before the final gate.

## Release boundary

The implementation and review fixes are JavaScript/TypeScript only. The native build and fingerprint are unchanged. Claude OG may integrate this accepted branch; no author correction round is required.

Next owner: Claude OG — Sol Medium merge seat; integrate the accepted review. Following-stage blocker: publishing remains owner-only.
