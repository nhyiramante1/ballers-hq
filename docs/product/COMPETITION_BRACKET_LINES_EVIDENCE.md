Status: submitted

# Knockout bracket connector lines and compact final — evidence

## Scope and provenance

- Branch: `codex-new/bracket-lines`
- Reviewed base: `claude-og/competition-cancelled` at `7c4724b8`
- Claim commit: `5717fcdb` (`start: knockout bracket connector lines`)
- Product surface: the existing knockout bracket on `competition/[id].tsx`; no production, native, schema, migration, dependency, build, or deployment changes.

## Implemented behavior

- Every pair of feeder ties now has two source arms, a joining stem, and a forward arm into the next-round tie. Undecided paths use the theme divider; a decided source arm uses primary, and the joined path becomes primary only after both feeders are decided.
- Three-round brackets use deterministic compact geometry: `3 × 94 px` columns plus `2 × 24 px` connectors = `330 px`, fitting the measured `358 px` content viewport of a 390 px demo without horizontal scrolling.
- Four-round brackets remain scrollable (`532 px`) and open at the first playable round. The 16-squad review fixture opens at quarter-finals with `scrollLeft=140`; the quarter-final and semi-final columns are fully visible together.
- The swipe hint is derived from measured viewport, content width, and current offset. It is absent for the fully visible 8-squad bracket and changes between both-, earlier-, and later-round messages at the corresponding scroll boundaries.
- Added a review-only 16-squad knockout fixture whose Round of 16 is decided and quarter-finals are active. It changes no production contract or persistence data.

Existing bye projection and tie-card behavior were not rewritten. The existing tiebreak winner note remains visible in the 8-squad demo, and the existing `canRecordWinner` capability gate still solely controls the Record winner action.

## 390 px web-demo evidence

- [8-squad bracket](../assets/competition-bracket-lines/8-squad-390.png): QF, SF, and Final are simultaneously visible; no swipe hint; decided paths and the existing “went through” note are visible.
- [16-squad bracket](../assets/competition-bracket-lines/16-squad-390.png): opens at QF with SF fully visible, earlier and later content off-screen, and the two-direction hint shown.

Live browser measurements for the 16-squad horizontal container were `clientWidth=358`, `scrollWidth=532`, initial `scrollLeft=140`, and maximum `scrollLeft=174`. At the right boundary the hint read `← Swipe across for earlier rounds`; at the left boundary it read `Swipe across for later rounds →`. The temporary local Metro real-path allowance used only to render these screenshots was restored before validation and is absent from the diff.

## Mutation evidence

Each probe was applied individually, observed failing, and restored before clean validation.

| Rule | Mutation | Witness |
| --- | --- | --- |
| Three rounds fit at 390 px | Compact column `94 → 110` | Layout test failed: expected `330`, received `378` |
| Four rounds open on the current round | Current-round finder forced to index `0` | Layout test failed: expected index `1`, received `0` |
| Hint reflects actual off-screen content | Right overflow forced to `false` | Layout test failed: expected `{ left: true, right: true }` |
| Only fully decided feeders highlight the joined path | Joined path keyed only to upper feeder | Connector-color test failed: expected divider, received primary |

## Validation

- Focused Vitest: **21/21 passed** across the bracket layout, competition view-model, and shared mock competition tests.
- Typechecks: shared, database, mobile, and web (`next typegen` plus `tsc --noEmit`) all passed with direct workspace-local binaries. The root `pnpm` wrapper is not used in this worktree because its `node_modules` is an owner-provided external junction that pnpm rejects as unsafe.
- Collection parity: **303 files**, passed.
- One full release run: **302/303 files and 3,197/3,200 tests passed**. The only failures are three stale source-shape assertions in `apps/web/src/app/tour-carousel-wiring.test.ts`; this branch changes neither that test nor either source file it reads, and `git diff 7c4724b8` confirms all three paths are byte-for-byte unchanged from the assigned base. No release rerun was performed.
- `git diff --check`: passed.

## Review request

Claude OG: review connector geometry and color semantics, the 390 px 8/16-squad screenshots, measured initial scroll/hint behavior, and the unrelated base-only release failures above. Integration remains blocked on independent acceptance.
