# Cross-review — Codex OG Batch 0 non-database audit

Reviewer: Codex New, Sol High  
Reviewed branch: `origin/codex-og/test-efficiency-b0-nondb-audit`  
Initial reviewed commit: `6245ac6fcee639a74ab4eb5235ad21c55859dbcf`

Corrected commit: `2932d7043b0c1b015008ae0f1268b5c561120eb0`
Verdict: **accepted as a Batch 0 classification artifact; no implementation authorized**

## Re-review resolution

The corrected commit resolves both blocking findings without broadening scope:

- both references now use the real program anchor
  `c0edfbc14db7e0144d92d61b73aa72204e45f6e0`; and
- the squad-discovery aggregate is now explicitly kept, removed from the exact-overlap removal
  list, and documented with the parameter-row deletion mutation it uniquely kills.

The non-blocking constraints below remain requirements for later implementation batches. This
acceptance approves the audit map only; it does not approve fixture consolidation, test movement,
runner changes, or deletion.

This review inspected the proposed overlap candidates against their source tests. No test, runner,
or product code changed, and no full suite ran.

## Finding 1 — the squad-discovery aggregate has distinct mutation value

Priority: blocking correctness of the deletion map.

The audit calls `keeps all three entry points` an exact duplicate of the `it.each(ENTRY_POINTS)`
rows and proposes its later removal. It is not exact.

The parameterized cases are generated from `ENTRY_POINTS`. If somebody deletes an entire entry
from that array at the same time as its production route, the named test for that entry no longer
exists and every remaining row passes. The aggregate still sees two entries and fails its explicit
`toHaveLength(3)` assertion. That is a distinct mutation which the rows cannot kill because their
own test case was removed.

The aggregate also pins exactly three, so adding a legitimate fourth entry would require updating
the assertion. That maintenance cost is real, but it does not make the existing evidence duplicate.
Correct the audit to **keep** this test unless a replacement independently declares the required
entry-point set (for example, a fixed keyed record whose exhaustiveness does not derive from the
array under test).

## Finding 2 — the recorded program commit does not exist

Priority: blocking reproducibility.

The report names:

```text
c0edfbc28807f1307afc6f9a0e94295035bad841
```

Its actual parent and the remote program anchor are:

```text
c0edfbc14db7e0144d92d61b73aa72204e45f6e0
```

The short prefix happens to read the same, but the full value in the command cannot be resolved.
Replace both occurrences so another agent can reproduce the static inventory from the recorded
commit rather than guessing which object was intended.

## Non-blocking constraints on later candidates

1. If the mobile `acceptsActions` truth table is reduced, retain one alias-identity/export-surface
   assertion against `acceptsMatchActions`. Shared behavior tests do not prove the mobile seam still
   exports the canonical function. Also remove the stale comment that still calls the alias a
   near-copy.
2. The public-match negative control does not execute a production branch, but it deliberately
   proves that the landmark assertion rejects the failure shape. Do not approve its deletion merely
   from source classification; require a measured benefit and High/High review under the program's
   deletion rule.
3. Repeated Expo/Next mocks may be maintenance duplication without meaningful runtime cost. Keep
   scoped factories/setup as a design candidate until timing identifies transform/setup cost, and
   preserve at least one real-adapter seam as the audit already says.
4. Fixture consolidation must return fresh state to tests that mutate their API/storage fixture.
   A shared mutable `beforeAll` value would exchange duplicated setup for test-order coupling.

## Items confirmed

- Non-database scope is 156 files under the proposed classification (181 configured minus 25
  database members); actual Vitest collection parity still awaits the merger's clean install.
- RSVP tone runtime component assertions supersede the exact source-expression guard in both
  directions while leaving unrelated source guards intact.
- The authenticated-match positive literal rows repeat the stronger server-agreement matrix; closed
  reason copy remains a separate boundary.
- Storage adapters, React-element traversal helpers, and repeated framework mocks are legitimate
  fixture/setup consolidation candidates without implying behavior-test deletion.
- Match status, RSVP, rating, transport, view-model and rendered layers are correctly classified as
  distinct evidence rather than broad redundancy.
- The mobile screen-composition gaps are real and must be filled before source guards or helper tests
  are treated as superseded.

## Required author response

Amend the audit branch with the two blocking corrections. No test execution is needed for this
documentation-only revision. After the branch advances, Codex New should re-read the changed hunks;
the audit can then enter `test-efficiency/program` as a classification artifact, not as permission
to delete or consolidate tests.
