Status: submitted

# Competition organiser deletion — implementation evidence

**Author:** Codex OG · **branch:** `codex-og/competition-organiser-deletion` · **base:**
`feature/matchday@2a0205c` · **reviewer:** Claude OG.

## Boundary implemented

Deleting the sole organiser of an unfinished competition now closes the competition as one unit.
The transaction locks owned unfinished competitions before it reloads hosted fixtures, marks each
competition cancelled, cancels every fixture with no reported result, and preserves every fixture
whose result revision proves it was played. A per-fixture handover choice is consumed but cannot
detach one game from the competition lifecycle. Each cancelled fixture remains in the deletion
outcome and retains the existing confirmed-player notification effect.

The stored organiser id remains as historical attribution to the anonymised user row; it no longer
grants action because the competition and its unplayed fixtures are terminal. No schema or migration
change is required.

The shared mock applies the same boundary directly to its competition state: the competition becomes
cancelled, unplayed fixtures leave the projected list and deletion outcome records them, while
played fixtures remain. This parity does not depend on L7's later demo-home scheduling correction.

## Failing-first witness

The new real-database witness first failed because the unplayed competition fixture was transferred
to the accepted home squad. The competition stayed active with its organiser account deleted. After
the correction, the same explicit handover input yields no transfer, the competition and unplayed
fixture are cancelled at the deletion timestamp, the fixture keeps its competition provenance and
historical organiser, and a second fixture with `resultRevision: 1` remains completed and uncancelled.

## Mutations replayed

- Replacing the locked owned-competition id set with an empty set restored the bad handover; the
  database witness failed on a non-empty transfer outcome.
- Reversing the shared mock's organiser ownership condition skipped the deleting organiser's
  competition; the parity witness failed because the explicit fixture choice remained unresolved.

Both mutations were restored before clean validation.

## Verification

- Focused account-deletion database and relevant shared-mock lifecycle suites: 4 files / 39 tests
  passed.
- `pnpm typecheck`: all four scoped workspace projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 311 files; 311 files / 3,253 tests passed in
  183.79 seconds.
- `git diff --check`: clean.

No migration, generated database artifact, live database write, deployment, feature-line merge, or
main-branch write was performed.
