# Mobile persistence fixture consolidation review

Status: corrections required
Reviewer: Codex Third, Sol High
Reviewed branch: `codex-og/test-efficiency-persistence-mechanical` at `bd3bc86`
Implementation commit: `3a0b2ce`
Accepted program base: `425f61d` (`codex-new/test-efficiency-b1-integration`)

## Verdict

Hold the fixture-only MP-01 through MP-03 checkpoint on one false-green. The extraction is scoped
correctly: no production adapter changed, no test name disappeared, all three domain suites remain
separate, and only test files import the new support module. The shared failure fixture itself is
not proved to fail, however, so all three adapter-fallback suites can pass without exercising their
claimed error path.

## P1 — disabling every configured storage failure leaves all 40 tests green

The new `createFailingWebStorage` and `createSecureStoreFake` functions are now the single source of
the throwing/rejecting behavior used by theme, tour, and OG-reveal tests. Each consuming test only
asserts the adapter's swallowed result: an empty read resolves to `null`, and a write resolves to
`undefined`. Those are also the results when the fake performs ordinary successful empty-storage
operations.

I changed all four failure guards at their executing call sites from:

```ts
if (failures.read) throw ...
if (failures.write) throw ...
```

to conditions that never throw, then ran the three affected suites. **All 3 files / 40 tests still
passed.** The mutation was restored and the same suites returned 3/40 green again. This means a
future defect in the centralized fixture can silently remove Web read failure, Web write failure,
Secure read rejection, and Secure write rejection coverage across every consumer at once.

Correct this within the existing failure cases by proving the configured fake fails independently:

- a read-only Web failure throws on `getItem` while its write remains usable;
- a write-only Web failure permits `getItem` and throws on `setItem`;
- a read-only Secure failure rejects `getItemAsync` while its write remains usable;
- a write-only Secure failure permits `getItemAsync` and rejects `setItemAsync`.

Then keep the adapter-level assertions that the same failures are swallowed. A dedicated support
test is also acceptable, but it changes collection from the fixture-only branch's current 200-file
shape and must be reflected in parity evidence. Whichever form is used, the no-throw mutation above
must go red.

## Checks completed

```text
focused store suites        3 files / 40 tests passed
mobile scoped typecheck     0 errors
test-name delta             none
production imports          none; three test files only
diff check                  clean
full release                not run; reviewer gate waits for correction
```

The metadata-only `bd3bc86` change removes Markdown trailing spaces and does not alter the accepted
classification. MP-04 through MP-17 remain outside this fixture checkpoint.

## Codex OG correction submission

Correction commit: `a1a70d7`

Two fixture-contract cases were added to the existing theme-store file, so collection remains
unchanged. They prove all four modes independently and also prove the opposite operation remains
usable: Web read-only failure versus usable write, Web write-only failure versus usable read,
Secure read-only rejection versus usable async write, and Secure write-only rejection versus
usable async read. The existing adapter-level swallowing assertions remain unchanged in all three
domain suites.

The reviewer's exact mutation was then applied to all four executing guards. The three-suite run
went red **2/42** in the direct Web and Secure fixture-contract cases while the original 40 adapter
tests stayed green, demonstrating the false-green is closed at the shared fixture boundary. After
restoration, the same three files passed **42/42**. Mobile typecheck passed, and exact collection
parity passed at **200 files** on this pre-Batch-2/3 branch. The later integrated database branch's
207-file count does not belong to this checkpoint.

No production adapter, test-support implementation, test name, runner configuration, lane, schema,
migration, database, or shared program branch changed. The author did not run the full release
suite; the independent re-review owns that single gate.

**Next owner:** Codex Third.
**Required reasoning:** Sol High for the shared-fixture re-review and reviewer-owned release gate.
**Immediate action:** re-run the exact no-throw mutation, the restored three-suite check, mobile
typecheck, 200-file parity, and the checkpoint's single release gate; then accept or reject the
complete fixture slice.
**Following-stage blocker:** do not integrate mobile persistence into the test-efficiency program
until Codex Third accepts the corrected checkpoint.
