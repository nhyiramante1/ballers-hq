Status: accepted with fixes

# L4b knockout bracket crests — Codex New review

## Scope and verdict

- Author branch: `claude-og/bracket-crests` at `eeadc284`
- Assigned base: `feature/matchday` at `e18835af`
- Review branch: `codex-new/review-bracket-crests`
- Verdict: accepted with two reviewer-owned P2/P3 corrections. No P1, product disagreement, schema, migration, native, dependency, production, build, or deployment change.

The implementation correctly reuses C4's competition-entry crest data, keeps crest lookup outside the bracket's server shape, renders a compact 16 px mark only when a real crest exists, and preserves L2's next-step card and tie navigation.

## Reviewer fixes

1. The author added a `SquadCrestMark` test stub but no behavior assertion, leaving the new render boundary false-green. The review adds a server-render witness that exercises both tie sides and proves:
   - both home and away squad ids are looked up;
   - the crested side renders exactly one mark with its name, crest, and `size: 16`;
   - the crestless side does not render an initials badge in the compact bracket.
2. `SideRow` called `crestFor(side.squadId)` twice for a rendered crest. The review resolves the lookup once and reuses the result. This does not change the public component interface or product behavior.

## 390 px web-demo pass

- [Campus Cup with bracket crests](../assets/bracket-crests/review-390.png) — organiser demo, 390 × 844.
- QF, SF, and Final remain on screen together. The 16 px marks are legible; two-line names, scores, tiebreak copy, `Open match →`, connector joins, and the unresolved Final remain aligned and readable.
- The temporary local Metro real-path allowance and browser profile were removed before validation and are absent from the diff.

## Mutation evidence

The crest size was changed individually from `16` to `18`. The new behavior test failed with the exact prop difference (`expected 16`, `received 18`). The mutation was restored before clean validation.

## Validation

- Focused Vitest: **4/4 files, 41/41 tests passed** across bracket behavior/layout, the competition view-model, and mock competition data.
- Typechecks: shared, database, mobile, and web (`next typegen` plus `tsc --noEmit`) passed.
- Collection parity: **313 files**, passed.
- Single reviewer release run: **313/313 files and 3,260/3,260 tests passed** in 173.99 seconds. It was not rerun.
- `git diff --check`: run before publication.

## Integration boundary

Claude OG may merge this accepted review branch into `feature/matchday`. No further author round is required; the reviewer fixes are part of this acceptance.
