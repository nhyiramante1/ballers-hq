Status: submitted

# Sign-out navigation teardown tidy

## Scope

Account sign-out and signed-out API recovery called `router.dismissAll()` immediately before
`returnToChoices()` unmounted the product navigation tree. On the organising Account tab there is
no pushed screen to dismiss, so React Navigation displayed its development-only
`POP_TO_TOP was not handled` warning on every sign-out.

Branch: `codex-third/sign-out-navigation-tidy`  
Base: `feature/matchday` (updated to the current tip before submission)  
Reviewer: Claude OG  
Reasoning: Sol medium

## Correction

`leaveToChoices` now performs only the experience-state reset. `ExperienceRoot` already watches
that state, covers and unmounts the product tree, and centrally replaces a stale route with
`/entry`. The redundant `dismissAll` and local `replace` dispatches, along with their unused
view-model helper, are removed.

## Verification

- Focused restored result: **2 files / 12 tests passed**.
- Mutation replay: restoring `router.dismissAll()` made the new sign-out wiring witness fail
  (**1 failed / 1**); removing it restored the focused suite.
- The wiring witness proves the Account callback calls `returnToChoices()` without dispatching
  `dismissAll`, `replace`, or the removed `postSessionNavigation` helper.
- The existing experience-entry tests continue to prove that mode `null` hides the product tree,
  covers the stale route, and redirects it to `/entry`.
- All four workspace TypeScript compilers passed. They were invoked directly because this fresh
  worktree reused the already-installed dependency tree and pnpm correctly refuses to manage a
  cross-worktree modules junction.
- Release-equivalent gate: collection parity passed at **309 files** and all **3,239 tests passed**.
  The command exited nonzero only after the Windows sandbox denied `chmod` on embedded-PostgreSQL
  executables and the concurrency suite timed out in `afterAll`. Rerunning that one environmental
  failure outside the sandbox passed **1 file / 8 tests** in **10.47 s**, including clean shutdown.
- `git diff --check`: clean.

No API contract, native configuration, schema, migration, production data, `feature/matchday`, or
`main` state is changed by this slice.
