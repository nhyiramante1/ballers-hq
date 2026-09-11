# Batch 2–3 combined integration dispatch

Designation owner: project owner, 2026-09-09

Designated merger: Codex New, Sol High

Status: accepted inputs prepared; combined integration and its single release gate remain

## Accepted inputs

Codex New should fetch and integrate these reviewed boundaries into one fresh scoped integration
branch from the current `origin/test-efficiency/program`:

| Order | Accepted boundary | Remote ref and anchor | Why it is included |
| ---: | --- | --- | --- |
| 1 | Corrected Batch 2 database classification | `origin/codex-new/test-efficiency-next-db-classification` at `7fe2407` | Closes the classification re-review prerequisite explicitly named by the pure-to-fast review |
| 2 | Pure-to-fast implementation plus review corrections | `origin/codex-new/review-test-efficiency-pure-to-fast` at `e958204` | Moves the 17 classified pure executions and includes the corrected rating boundary and review record |
| 3 | Route-composition implementation plus review corrections | `origin/codex-new/review-test-efficiency-route-composition` at `42ed7a5` | Carries the accepted parser, async-settlement, and projection evidence |
| 4 | Exact-redundancy deletion batch | `origin/codex-og/test-efficiency-b3-exact-redundancy` at the current remote head | Removes nine net executions with owner-relayed consolidated Sol High acceptance and no correction batch |

The exact-redundancy acceptance was relayed by the owner for implementation commit `26aa244` and
recorded in the same branch. No remote review SHA existed at the confirming fetch, so do not invent
one in the integration history.

## Integration order

1. Fetch all remotes and create a fresh `codex-new/*` integration branch from current
   `origin/test-efficiency/program`.
2. Merge current `origin/main` before the accepted program branches. Resolve the source of truth at
   execution time: CV-172 may advance main after this dispatch, and the program should not freeze a
   stale main SHA into its milestone gate.
3. Merge the four accepted inputs in the order above, preserving reviewed commits and review docs.
4. Run static inventory and collection parity before execution. Derive the expected file/execution
   totals from the integrated tree rather than copying a stale number from an individual review.
5. Run `test:release` exactly once on the combined integration head. Retain the first result and do
   not rerun to seek a lower milestone time.
6. Record the integrated SHA, collection totals, execution totals, Vitest duration, command wall
   time, machine/cold-warm conditions, and every failure if the gate is not green.

## Conflict and scope notes

- The database-classification branch began before Batch 1. Preserve Batch 1's current lane and
  collection configuration if Git reports configuration overlap; the classification adds benchmark
  tooling and evidence, not permission to replace the accepted runner.
- The pure-to-fast changes own server test placement. Route composition owns existing API-route
  test assertions. Batch 3 owns five non-database test-body reductions. Their production/test paths
  do not overlap.
- Documentation may overlap in program status prose. Keep the newest factual state: Batch 1
  integrated; the listed Batch 2/3 boundaries accepted; combined gate pending until it actually
  runs.
- Do not integrate the unreviewed persistence-mechanical branch merely because it is nearby. It is
  not one of the owner-designated accepted inputs.
- Do not push or merge `main`. This designation covers only the shared test-program line after the
  combined integration is verified.

## Release interpretation

The earlier individual review gates remain evidence and must not be repeated. They reported 105.8s
for route composition and 206.5s for pure-to-fast under different machine/worktree conditions. The
combined gate is the first comparable integrated checkpoint and must report conditions rather than
claiming improvement from an uncontrolled comparison. The owner-approved milestone remains 90s;
passing tests without meeting that time is correctness success and milestone miss, not permission
to hide or rerun the result.

## Dispatch footer

- **Next owner:** Codex New
- **Required reasoning:** High
- **Immediate action:** build the combined integration from the four accepted inputs and run the
  single integrated release gate
- **Following-stage blocker:** shared-program update waits only on the combined integration and its
  retained first release result; any conflict that changes runner, collection, or accepted evidence
  requires explicit High resolution before proceeding

End the merger run with the same four-field footer and name the next owner even if the gate fails.
