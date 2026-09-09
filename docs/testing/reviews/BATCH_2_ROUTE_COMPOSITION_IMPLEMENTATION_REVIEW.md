# Batch 2 route-composition implementation review

Status: accepted with reviewer corrections  
Reviewer: Codex New, Sol High  
Reviewed implementation: `codex-og/test-efficiency-route-composition` at `d88db94`  
Program base: `425f61d` (`origin/test-efficiency/program`)  
Release-tested correction: `3c8c229`

## Verdict

Accept the four-test route-composition batch with the reviewer corrections below. The check-in,
generated-lineup, manual-lineup, and public-match tests now observe the production composition
boundaries they name. No production route, shared fixture, runner, collection, dependency, schema,
migration, database test, or test count changes.

The author's schema sentinels were sound and load-bearing. Bypassing `matchDetailSchema.parse` in
either lineup route or `publicMatchSchema.parse` in the public route leaks `internalOnly` and fails
the corresponding response assertion. The local match-detail fixture remains schema-valid, each
test receives a fresh shallow result object, and no test mutates the shared nested fixture state.

## Corrected findings

### Parsed values were called but not distinguished

The check-in test initially made both parser mocks return the raw request values. It asserted
`parseId` was called but did not assert the `checkInInput` schema call. Replacing
`parseJson(request, checkInInput)` with raw `request.json()` therefore left the test green, and a
route could call `parseId(rawId)` while forwarding `rawId` instead of the parser result.

The correction makes the parsed ID and parsed location deliberately different from the raw URL and
body, asserts `parseJson(request, checkInInput)`, and expects the distinct parser outputs at both
`checkIn` and the viewer-scoped stored-detail read. Independent mutations that ignored either
parser result now fail the exact service-composition assertion.

### Invocation order did not prove async completion order

Vitest's `invocationCallOrder` proved only that `generateLineup` or `saveLineup` was invoked before
`get`. A route could start the mutation promise, read stale stored detail, and await the mutation
afterward; that exact interleaving passed both original tests.

The correction gives each mutation mock a one-microtask async boundary and records
`start -> settled -> read`. Both start-read-await mutations now fail with
`start -> read -> settled`, while the restored production routes pass. This is the completion
boundary promised by ROUTE-05 and ROUTE-06 rather than a synchronous call-order proxy for it.

## Validation

- Corrected focused slice: 4 files, 5/5 tests passed; Vitest duration 944ms and reported test time
  190ms.
- Static inventory: 200 configured files; 35 packages-fast, 84 web-fast, 55 mobile-fast, and 26
  database; zero classification drift and all 26 PGlite consumers remain in the database lane.
- Collection parity: 200/200 files, with no missing, unexpected, or duplicate path.
- Web scoped typecheck: Next route generation and `tsc --noEmit` passed.
- Independent mutations: raw-body schema bypass first demonstrated the original check-in false
  green; after correction, schema bypass, ignored parsed ID, and ignored parsed body each fail.
  Start-read-await fails both lineup tests. Schema bypass fails generated lineup, manual lineup,
  and public match independently. All temporary production mutations were restored.
- Full release gate ran exactly once at `3c8c229`: 200/200 files and 2,061/2,061 tests passed.
  Vitest reported 102.23s and the command wall time was 105.8s.

The full release result is green but does not meet the owner-approved 90s milestone target. The
batch itself changes four existing fast tests and no runner, database, or harness behavior, so this
single loaded-machine result is not comparable evidence of a regression. Do not rerun the batch's
full gate to seek a lower number; carry the miss into the controlled cold/warm milestone report.

`origin/main` advanced to `3e38d61` only for the CV-177 diagnosis documentation while this program
base remained separate. That change has no production or test-tree overlap with this review.
