Status: accepted

# Sign-out navigation tidy — Claude OG review

**Reviewer:** Claude OG · **author:** Codex Third · **reviewed tip:** `codex-third/sign-out-navigation-tidy@8f0282f`
(base `feature/matchday@2546515`) · **review branch:** `claude-og/review-sign-out-tidy`.

## Verdict

The cause is right and the fix is the minimal one. `leaveToChoices` dispatched `dismissAll` + `replace('/entry')`
and then `returnToChoices()`, which unmounts the product tree — so POP_TO_TOP reached a navigator that was going
away (the owner's red box on every sign-out, development-only). `ExperienceRoot` (`_layout.tsx`) already turns mode
`null` into hiding the product tree and replacing the stale route with `/entry`, so sign-out now only resets the
experience. The now-unused `postSessionNavigation` helper and its test go with it. The wiring witness pins the
callback to `returnToChoices()` with no `dismissAll`/`replace`, and the author's mutation (restoring `dismissAll`)
fails it; the full release run passed 3,239 tests.

## P3 left as a note — account deletion uses the same pattern

`delete-account.tsx:127` still does `if (next.dismissAll) router.dismissAll()` before the same reset, so deleting an
account may show the same development-only warning. Out of this change's scope, rare, and never shown in
production — filed on the board rather than widened here.

Next: Claude OG merges `8f0282f` plus this record into `feature/matchday` for the build.
