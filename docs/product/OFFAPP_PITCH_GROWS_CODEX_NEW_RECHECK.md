Status: accepted with fixes

# Off-app pitch growth — Codex New post-merge re-check

## Settled base

- Reviewed implementation: `claude-og/offapp-pitch-grows` at `1d8c838e`.
- Post-merge base: `feature/matchday` at `77204953`.
- Review branch: `codex-new/recheck-offapp-pitch-grows`.

The addition is accepted after two P2 fixes and one P3 evidence correction. No P1 or product-design disagreement remains. The owner's pending choice about whether typed off-app matches should keep the legacy waitlist past `maxPlayers` is unchanged; this review preserves the currently stated boundary.

## Reviewer corrections

1. **The maximum now applies to the first off-app generation as well as later refills.** `oneSideGrows` was consulted only when a formation already existed, so generating a typed-opponent lineup for an over-cap legacy roster put every confirmation on the pitch. First generation now selects the earliest confirmations up to `maxPlayers`; a squad-v-squad side still keeps its established per-side behavior.
2. **Mock roster writes now exercise the same off-app refill path as the server.** `generatedLineup` understood `oneSideGrows`, but both mock triggers still required `opponentName == null`, making the new path unreachable after a join or drop. One-squad mock matches now start and refresh their lineup whether the opponent is in-app or typed, while fixed two-squad matches remain excluded.
3. **The database witness now changes the roster after lock.** The submitted test claimed before-and-after-lock coverage but its locked half made no roster change and expected no revision. It now confirms an eighth player after lock and proves the side advances its revision and grows to eight.

## Preserved boundaries

- A typed off-app lineup remains fixed to side `a` and grows with the earliest confirmations up to the maximum, before and after lock.
- Confirmations past the maximum retain the currently reviewed waitlist behavior; this re-check does not make the unresolved product choice.
- Ordinary in-squad matches keep two balanced sides and the bench rule from the accepted parent review.
- Squad-v-squad lineups keep their existing per-side capacity and refresh behavior.
- Automatic lineup-final notification remains a once-at-lock effect; roster-driven growth does not send it on every join.
- No migration, native dependency, production write, or deployment is introduced.

## Mutation evidence

Each probe was applied alone and restored:

| Mutation | Witness that failed |
| --- | --- |
| Ignore `oneSideGrows` during first generation | `grows a one-side off-app lineup past its first formation, up to max` |
| Restore the mock's `opponentName == null` refill exclusion | `refills a seeded off-app side on its first roster write` |
| Exclude typed opponents from the server's resizable one-squad boundary | `grows an existing off-app side with a new confirmation, before and after lock` |

## Validation

- Focused correction suite: 3 files, 84 tests passed.
- Workspace typecheck passed across shared, database, mobile, and web.
- Single full `test:release`: collection parity passed at **340 files**; **340/340 files** and **3,465/3,465 tests** passed in **537.26 s**.

## Handoff

The accepted fixes are already based on the settled `feature/matchday` merge. Claude OG remains the merge/release seat; publication to `main` and any live update remain owner-controlled.
