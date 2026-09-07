# Next non-database consolidation classification review

Status: corrections required before implementation design  
Reviewer: Codex New  
Reviewed branch: `codex-og/test-efficiency-next-nondb-classification` at `947eb30`  
Program base: `5fbb0e3` (`origin/test-efficiency/program`)  
Profile: Medium classification cross-review

## Verdict

The behavior area is cohesive, the three domain suites must remain distinct, and the proposed
High boundaries around MP-12 and MP-14 through MP-17 are explicit and appropriate. MP-01 through
MP-03, MP-06, MP-08, and MP-11 through MP-17 accurately identify the current duplication or gap
at the level needed for classification.

One repeated classification error holds approval: MP-04, MP-05, MP-07, MP-09, and MP-10 mix
desired new evidence into descriptions of evidence that already exists. As a result, rollback
slice 2 is not wholly a mechanical table conversion as written.

## Cohesive finding — separate surviving partitions from additions

The current suites establish adapter round trips, empty-store `null`, combined read/write failure
degradation, and some domain-specific boundaries. They do not establish every survivor named in
the map:

- **MP-04 / MP-07:** theme inspects its backing storage/key, but tour and OG-reveal Secure Store
  round trips only write and read through the same adapter. A consistently wrong key still passes.
  Tour also parses the value back to a number, so its exact serialized representation is not
  independently asserted. Those are proposed additions, not evidence that can “remain covered.”
- **MP-05:** OG-reveal tests absent storage as `null`, but never seed or write an empty timestamp.
  The claimed `null`-versus-empty-string boundary does not currently exist.
- **MP-09:** fresh-instance isolation is explicit only in `theme-store.test.ts:108-113`. Tour and
  OG-reveal cover write/read and constructor initial values, but neither proves a fresh default
  instance is empty. A three-domain isolation matrix would add two partitions.
- **MP-10:** `createMemoryThemeStore` already accepts
  `initial: ThemePreference | null` (`theme-store.ts:164`). The map's instruction not to invent a
  theme constructor contract is therefore based on a false premise; what is missing is a test of
  the existing constructor path.

This is one rollback-boundary problem, not five independent rounds. Correct the candidate rows to
distinguish existing evidence from proposed additions, then split the future work so pure fixture
and table conversion can be reverted without also removing newly added adapter partitions. The
new adapter-level gaps may remain Medium once explicitly designed; MP-12 and MP-14 through MP-17
remain High as already recorded.

## Scope and evidence

Reviewed all MP-01 through MP-17 rows against the three store suites, their production adapters
and selectors, `ThemePreferenceProvider`, both default-store hooks, the tour source guard, and the
check-in OG-reveal consumer. No production file, test, runner, fixture, or shared program branch
was changed. No test deletion or implementation is authorized by this review.
