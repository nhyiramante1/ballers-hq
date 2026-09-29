Status: accepted with fixes

# Launch update hold — Codex Third review

## Reviewed state

- Author branch: `claude-og/launch-update-hold` at `1ada5905`.
- Base: `feature/matchday` at `4e744c2`.
- Review branch: `codex-third/review-launch-hold`.
- Reasoning: `Sol · medium`.

## Verdict

The launch hold cannot permanently keep the app from opening under the reviewed paths.

- Development, web, and other update-disabled runtimes initialise ready and never run the hold.
- Offline and service failures are contained as `failed`; the gate releases immediately.
- A check, fetch, or reload that never settles loses the 1.5-second race and returns `deferred`.
- A reload promise that resolves without replacing the runtime keeps the loading ball briefly, then
  the component's independent five-second fallback releases the existing bundle.
- Work that finishes after the budget observes `expired` and cannot request a new reload from the
  completed check/fetch path.
- Effect cleanup prevents either asynchronous completion path from updating an unmounted gate.

No product defect was found. The reviewer added the missing failure-sensitivity coverage for a
never-settling check, a never-settling reload, the resolved-without-restart fallback, a contained
failure, and the disabled-runtime pass-through.

## Evidence

- Focused gate: 2 files / 16 tests passed.
- Fast gate: 281 files / 2,701 tests passed in 24.24 seconds.
- Typecheck: shared, database, mobile, and web passed; web route types regenerated successfully.
- Mutation: replacing the budget race with an unbounded wait made the hanging-check witness time
  out at 500 ms, as intended; the source was restored and the focused gate passed afterward.

No production, deployment, `main`, migration, runtime-version, or feature-base state was changed.
