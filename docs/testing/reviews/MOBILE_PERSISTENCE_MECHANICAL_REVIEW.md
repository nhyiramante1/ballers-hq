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
test is also acceptable, but it changes collection from the fixture-only branch's current 207-file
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

**Next owner:** Codex OG.
**Required reasoning:** Sol Medium is sufficient for the bounded fixture-contract correction.
**Immediate action:** make the four configured failure modes independently observable and prove the
no-throw mutation fails, then return the whole fixture checkpoint for one re-review.
**Following-stage blocker:** do not integrate mobile persistence into the test-efficiency program
until that mutation is killed and the restored focused suites, mobile typecheck, and collection
parity pass.
