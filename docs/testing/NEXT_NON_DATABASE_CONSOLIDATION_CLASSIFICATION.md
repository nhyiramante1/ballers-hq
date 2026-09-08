# Next non-database consolidation classification — mobile persistence adapters

Status: Medium-profile groundwork only; no implementation or deletion authorized  
Program base: `5fbb0e3` (`origin/test-efficiency/program`)  
Owner: Codex OG  
Scope: mobile theme, tour, and OG-reveal persistence tests and their immediate composition seams

## Cross-review handoff — Codex New action required

Review this classification against `origin/test-efficiency/program` at `5fbb0e3`. The owner has
reconfirmed that test-efficiency authoring and cross-review stay between Codex New and Codex OG;
no Claude seat is part of this review route.

Confirm that MP-01 through MP-17 accurately describe the current mobile persistence tests, that
the proposed rollback slices do not mix fixture-only work with composition or reachability work,
and that every High-profile boundary remains explicit. Publish the verdict or cohesive findings on
Codex New's own scoped review branch and wake Codex OG if corrections are required.

This is a review request only. It does not authorize implementation, deletion, runner changes,
shared-fixture changes, semantic consolidation, or integration into the shared program branch.

## Why this is one behavior area

The theme preference, onboarding-tour version, and OG-reveal timestamp are three small pieces of
device-local state. Each has a synchronous Web Storage adapter, an asynchronous Secure Store
adapter, a memory fallback, and a default-selector function. Their test files independently build
nearly identical storage doubles and repeat the same adapter conformance partitions.

The domain values are deliberately different: a validated theme enum, a parsed integer version,
and an opaque timestamp string. Consolidation should therefore share only test infrastructure and
table shape. It must leave domain parsing, key names, default selection, provider/hook composition,
and user-visible reachability independently evidenced.

Files classified:

- `apps/mobile/src/lib/theme-store.test.ts`
- `apps/mobile/src/lib/tour-store.test.ts`
- `apps/mobile/src/lib/og-reveal-store.test.ts`
- `apps/mobile/src/providers/theme-preference-provider.tsx`
- `apps/mobile/src/hooks/use-tour-store.ts`
- `apps/mobile/src/hooks/use-og-reveal-store.ts`
- the immediate tour redirect, tour screen, and check-in consumers

## Candidate map

| ID | Current evidence | Classification | Proposed treatment | Evidence that must survive |
| --- | --- | --- | --- | --- |
| MP-01 | Three local `fakeStorage` implementations | Duplicated setup | Extract one typed, fresh-per-call Web Storage fake in mobile test support | Per-test isolation, null for an absent key, and inspectable namespaced writes |
| MP-02 | Three local throwing Web Storage doubles | Duplicated setup | Replace with one explicit failing-storage factory | Both read and write failures remain independently observable and swallowed only by the adapter |
| MP-03 | OG-reveal and tour local Secure Store fakes plus theme's nested variant | Duplicated setup | Extract one configurable async Secure Store fake with fresh state | Async call shape, inspectable keys, absent-value null, and independent read/write failure modes |
| MP-04 | Web round-trip cases exist in all three suites; only theme independently inspects the backing value and production key | Repeated input partition plus adapter-evidence gap | Table-drive the existing round trips; add tour and OG-reveal key/serialization assertions as a separate evidence slice before consolidation | Existing returned domain values and theme's physical key/value assertion; new tour and OG-reveal physical assertions are additions, not survivors |
| MP-05 | All three suites cover absent Web Storage as `null`; OG reveal does not cover a stored empty timestamp | Repeated absent-store partition plus proposed domain boundary | Share only the existing absent-store assertion shape; design an empty-timestamp case separately before claiming that distinction | Existing absent-store `null` behavior remains; any empty-string boundary is new evidence and must not disappear inside a mechanical conversion |
| MP-06 | Web read/write failure cases in all three suites | Repeated input partition | Table-drive read and write failure expectations with named domain rows | Reads resolve to `null`; writes resolve without breaking the calling interaction |
| MP-07 | Secure Store round trips exist in all three suites; tour and OG reveal write and read through the same adapter without independently asserting the physical key/value | Repeated input partition plus adapter-evidence gap | Table-drive the existing async round trips; add independent tour and OG-reveal key/serialization assertions in the new-evidence slice | Existing native round trips remain; physical key/value checks for tour and OG reveal are additions, not current coverage |
| MP-08 | Secure Store rejection cases in all three suites | Repeated input partition | Table-drive with the shared configurable fake | Keychain rejection is still tested for both read and write; no synchronous fake substitution |
| MP-09 | All three suites cover memory write/read; only theme explicitly proves a fresh default instance is empty | Repeated input partition plus two missing isolation cases | Table-drive the existing lifecycle cases; add tour and OG-reveal fresh-instance isolation in the separate adapter-evidence slice | Existing write/read behavior and theme isolation survive; tour and OG-reveal isolation are new partitions |
| MP-10 | OG reveal and tour test constructor initial values; `createMemoryThemeStore` also accepts an initial preference but that existing path is untested | Missing adapter partition | Add a focused theme initial-value case in the new-evidence slice, then consider a named three-domain matrix | All three production constructor paths accept and return their exact valid domain value |
| MP-11 | Tour corrupted-number case and theme invalid-enum cases | Domain-specific partition | Keep as separate named tables local to their suites | `NaN`/invalid versions and unknown theme strings remain rejected for different reasons |
| MP-12 | Theme `persists` assertions repeated in secure, default-selector, and final reporting blocks | Near-overlap requiring mutation proof | Eventually keep one explicit adapter matrix plus selector-focused assertions | The CV-51 mutation—native secure persistence makes the toggle reachable—must still fail at the selector/provider seam |
| MP-13 | `createDefaultThemeStore` tests cover Web-first, Secure Store, and memory fallback | Table-driven conversion candidate | Preserve as a three-row precedence table only if diagnostics still name the selected adapter | Web must win even when Secure Store exists; native must select Secure Store; neither must select memory |
| MP-14 | No equivalent default-selector tests for tour | Composition gap | Add focused selector evidence before treating shared adapter tests as sufficient | Web-first precedence, native Secure Store selection, and memory fallback for `createDefaultTourStore` |
| MP-15 | No equivalent default-selector tests for OG reveal | Composition gap | Add focused selector evidence before treating shared adapter tests as sufficient | Web-first precedence, native Secure Store selection, and memory fallback for `createDefaultOgRevealStore` |
| MP-16 | Theme provider accepts an injected store, but this classification found no focused provider test | Composition/reachability gap | Add one narrow provider interaction test before reducing selector/property overlap | Stored preference is read, resolved mode reaches context, writes use the selected store, and persistence gates the control |
| MP-17 | Tour and OG-reveal hooks construct default stores, while consumer evidence is helper/source oriented | Composition/reachability gap | Add one narrow hook-to-consumer path per domain before retiring any source guard | Tour redirect/screen reads and writes the version; successful check-in writes the reveal timestamp through the default seam |

## Rollback-oriented implementation slices

This map is intentionally larger than one edit. If approved later, split it by rollback boundary:

1. **Fixture-only support:** MP-01 through MP-03. No production file and no assertion count change.
2. **Mechanical conformance tables:** convert only the already-existing partitions in MP-04
   through MP-11 and, if mutation evidence agrees, MP-13. Keep every existing named behavior;
   this is not a deletion batch and must not absorb the additions identified below.
3. **Missing adapter evidence:** add the tour/OG-reveal key and serialization assertions from
   MP-04 and MP-07, the OG-reveal empty-string boundary from MP-05 if its contract warrants it,
   tour/OG-reveal fresh-instance isolation from MP-09, and theme's existing initial-value path from
   MP-10. This remains a Medium adapter-level slice, separate from mechanical conversion.
4. **Missing composition evidence:** MP-14 through MP-17. These add evidence and may require High
   because they choose provider/hook seams and rendering boundaries.
5. **Overlap decision:** MP-12 only after the composition evidence exists and a mutation probe
   demonstrates that the proposed survivor kills the CV-51 failure. Any removal remains High/High.

Do not combine fixture extraction with provider/hook changes. A fixture rollback should not remove
new reachability evidence, and a composition-harness rollback should not restore duplicated fakes.

## Explicit keep boundaries

- Keep three domain suites. Similar adapter mechanics do not make theme validation, tour-version
  parsing, and OG-reveal timestamp persistence one behavior.
- Keep namespaced-key assertions for all three domains; sharing a storage backend increases, rather
  than reduces, collision risk.
- Keep both Web Storage and Secure Store evidence. One is synchronous and may throw on property
  access/call; the other is asynchronous and may reject.
- Keep memory fallback evidence because default selectors intentionally use it when persistence is
  unavailable.
- Keep provider/hook and consumer evidence distinct from adapter tests. A correct adapter does not
  prove the application selected it, read it, or used its result to render or navigate.

## Validation contract for a later approved batch

For fixture, table-only, or new adapter-evidence work, run only the three focused store suites and
the mobile scoped typecheck. Compare test names before and after so table conversion does not
silently collapse a partition, and record additions separately from surviving cases. Do not claim
runtime savings without three comparable mobile-fast samples.

For MP-12 or MP-14 through MP-17, switch to High before design or implementation. Record the
specific mutation or reachability failure each new or surviving test catches. No full release run,
runner change, global setup change, fixture sharing across projects, test deletion, or shared
program integration is authorized by this classification.
