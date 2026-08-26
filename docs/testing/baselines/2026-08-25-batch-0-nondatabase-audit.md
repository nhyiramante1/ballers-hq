# Batch 0 non-database audit — 2026-08-25

Program commit: `c0edfbc14db7e0144d92d61b73aa72204e45f6e0`

Source state before this report: clean

Audit owner: Codex OG

Scope: non-database tests only; no test deletion, runner change, product change, or timing claim

## Reproducible scope

Command:

```powershell
node scripts/test-inventory.mjs --commit=c0edfbc14db7e0144d92d61b73aa72204e45f6e0
```

Result:

| Classification | Files |
| --- | ---: |
| Configured project globs | 181 |
| `packages` | 32 |
| `web` | 102 |
| `mobile` | 47 |
| Named `*.database.test.*` | 24 |
| Actual `createTestDatabase()` consumers | 25 |
| Non-database files in this audit | 156 |

The inventory is static. Codex New owns collection parity and execution timing, so this lane did
not duplicate `vitest list` or a full test run. Runtime benefit remains unproven until the baseline
records collected files and cold/warm timings.

## Decision summary

The non-database suite is not broadly redundant. Most apparent repetition is useful separation
between a domain rule, a transport adapter, a rendered component, and a route or screen that wires
them together. The audit found a smaller, actionable set:

1. repeated test scaffolding that can be shared without removing evidence;
2. a few exact duplicate assertions and one test that exercises only its own assertion method;
3. status partitions that should remain at more than one layer, with local duplicates removed;
4. mobile helper tests whose screens are not rendered, leaving composition and reachability gaps;
5. source-text guards that are valuable bridges today but should not become the permanent mobile
   rendering strategy.

No item below is authorized for deletion by this report. Batch 3 still requires High author and
High cross-review against the program's five deletion criteria.

## Repeated fixture and setup map

### A. Storage adapter fixtures — strong consolidation candidate

The following three files independently define substantially the same `fakeStorage`,
`throwingStorage`, and secure-store fake:

- `apps/mobile/src/lib/og-reveal-store.test.ts`
- `apps/mobile/src/lib/theme-store.test.ts`
- `apps/mobile/src/lib/tour-store.test.ts`

The OG-reveal and tour versions are nearly literal copies. Theme adds typed storage and a
configurable failing secure store. Extracting small in-memory Web Storage and Secure Store test
adapters would remove setup drift while keeping each domain's round-trip, corruption, fallback,
and failure assertions local. This is fixture cleanup, not a reason to merge the three behavior
suites.

### B. React-element traversal — strong consolidation candidate

Four mobile component suites independently recurse through returned React elements to collect
button-like children:

- `components/experience-entry.test.tsx`
- `components/match/check-in-panel.test.tsx`
- `components/match/rsvp-control.test.tsx`
- `components/match/roster-row.test.tsx`

A typed `collectElementsByProp(node, "label")` helper would reduce four subtly different tree
walkers. Keep the interaction assertions in their current component suites; only the traversal
mechanism is duplicated.

### C. Framework mocks — consolidate cautiously

- Nine mobile component/screen suites repeat the same `expo-symbols` `SymbolView` stub.
- Five mobile suites repeat the same `expo-image` `Image` stub.
- Three web component suites repeat the same anchor-shaped `next/link` stub.

A project-local test setup could centralize stable native module shims, but a global mock can hide
an integration failure from every suite at once. Prefer exported mock factories or a narrowly
scoped component-test setup, and retain at least one separate wiring check for each real adapter.
This is a Batch 1 runner/setup design decision, not a mechanical Batch 0 edit.

### D. Repeated fixture lookup — low-risk local cleanup

- `apps/mobile/src/lib/http-match-api.test.ts` reads
  `createFixtureState().matches[0]` eight times.
- `apps/web/src/components/public-match/public-match-view.test.tsx` creates a mock API and loads a
  public match twelve times.

Local fixture builders or immutable `beforeAll` fixtures would reduce noise. They should return a
fresh clone to mutation tests; sharing a mutable mock API instance would couple test order and is
not recommended.

## Exact or near-exact evidence overlaps

### 1. Squad discovery aggregate assertion — keep

`apps/web/src/app/squad-discovery-is-reachable.test.ts` uses `it.each(ENTRY_POINTS)` to assert all
three required paths. Its final `keeps all three entry points` test also pins the required set's
cardinality. That is distinct evidence: deleting an entire parameter row and its production entry
point removes the named test along with the behavior, while the fixed count still fails. The count
does add maintenance when a legitimate fourth entry point arrives, but it must remain unless the
required set moves to an independently exhaustive declaration rather than deriving from the same
array as the parameterized rows.

**Decision:** keep the aggregate test. It is not an exact-overlap removal candidate.

### 2. RSVP tone source guard — runtime component coverage supersedes it

The `RsvpControl tone — CV-101a` block in
`apps/web/src/app/rsvp-and-share-buttons.test.ts` searches mobile source text for the implementation
expressions. `apps/mobile/src/components/match/rsvp-control.test.tsx` now renders the component and
proves the stronger behavior in both directions:

- when the viewer is out, rejoin owns the primary tone and the selected out option does not;
- for every non-out state, the current selection remains the only primary action.

The runtime tests cover the same mutation while allowing refactoring of variable names and
expression shape.

**Batch 3 candidate:** remove only the RSVP-tone source block. Keep the ActionButton icon and
ShareMatchButton wiring guards until equivalent runtime component tests exist.

### 3. Public-match assertion self-test — no production evidence

`apps/web/src/components/public-match/public-match-view.test.tsx` contains
`would reject a guest action rendered after the landmark closes`. It appends a marker to already
rendered HTML and proves that `indexOf(marker) > indexOf("</main>")`. It invokes no changed
production branch and protects only the test author's string-index technique. The adjacent tests
already render the real slot and prove that it is inside `<main>` and above the roster.

**Batch 3 candidate:** remove the assertion self-test; retain both production render assertions.

### 4. Mobile action-status alias — canonical behavior is tested elsewhere

`apps/mobile/src/view-models/match.ts` now re-exports the canonical shared
`acceptsMatchActions` as `acceptsActions`. The mobile suite still contains:

- a full status truth table for `acceptsActions`;
- a second explicit `live` assertion;
- comments claiming the predicate is a near-copy that mobile cannot import.

That comment describes the pre-consolidation implementation. The canonical truth table and the
explicit live regression already live in `packages/shared/src/match-rules/index.test.ts`; web also
checks agreement with the real RSVP decision. Mobile typechecking proves the alias can be imported
by the screen.

**Batch 3 candidate:** remove the two mobile behavior repeats, or replace them with one alias
identity/export-surface assertion if cross-review finds the alias itself contractually valuable.
Separately remove the stale explanation even if the tests remain.

### 5. Authenticated web status partitions — partly duplicated, partly distinct

`apps/web/src/view-models/authed-match.test.ts` first checks every derived status against the real
server RSVP decision. It then repeats the four open statuses as literal `answerable === true`
cases. Those four rows add no new evidence. The closed-status rows do add a distinct assertion:
every closed state supplies human-readable `closedReason` copy.

**Batch 3 candidate:** remove the four positive literal rows. Retain the server-agreement table and
retain a table over closed statuses for non-empty reason copy; the repeated `answerable === false`
inside the closed-copy table may be dropped if the agreement table remains.

### 6. Theme persistence flags — repeated property assertions

`apps/mobile/src/lib/theme-store.test.ts` proves secure persistence in the secure-store block,
proves default adapter selection in the default-store block, then repeats web, secure, and memory
`persists` flags in `store persistence reporting`. The property is product-significant, but its
same values are asserted more than once.

**Batch 3 candidate:** keep one explicit adapter matrix for `persists`, and keep default-selection
tests focused on which adapter is selected. Confirm by mutation that removing the repeated flags
does not lose the CV-51 regression.

## Repeated input partitions: what should remain

### Match status is intentionally tested across layers

The same eight statuses appear in shared rules, mock behavior, web view models, mobile view models,
and rendered web components. They are not interchangeable evidence:

| Layer | Evidence to preserve |
| --- | --- |
| Shared match rules | Canonical exhaustive truth table and the explicit `live` regression |
| Server agreement | A real `deriveStatus`/`decideRsvp` scenario agrees with the shared-facing view |
| Mock API | Mock mutations accept and reject on the same boundary as production |
| HTTP client | Contract error and serialization behavior survive transport |
| Rendered web components | Controls disappear and explanatory copy/records remain |
| Mobile screen | Still missing broad composition evidence; do not mistake helper tests for it |

Optimize duplicated rows *within* a layer, not by deleting whole layers.

### Confirmed, conditional, pending guest, and waitlist partitions are also cross-layer

Shared rules decide who counts. Mock suites prove mutable fixture behavior. Web/mobile view models
separate rosters and copy. Rendered components prove the figures and labels do not fuse. A shared
rule test cannot replace the rendered `Guests pending` evidence, and a rendered fixture cannot
replace the canonical rule's exhaustive RSVP partition.

### Rating tests cover different units

Shared rating tests cover domain math. Mobile rating tests cover star stepping, ten-point input,
refusal copy, rateable teammates, and existing submissions. Server/route tests cover authorization,
windowing, and persistence. Similar boundary values should remain where their units differ.

## Table-driven candidates

Table conversion is worthwhile only when it improves diagnostics or removes duplicated setup. It
does not automatically make Vitest faster.

1. `apps/web/src/lib/env.test.ts`: convert raw explicit-boolean loops to named rows so a failing
   value identifies itself and does not prevent later values from executing. Keep separate tests
   for absence/default behavior and release-only Apple requirements.
2. `apps/mobile/src/lib/http-match-api.test.ts`: the bodyless refusal statuses can share a named
   expectation table for code, actionable copy, and missing-resource classification. Preserve the
   contract-shaped 404 as a separate positive counterexample.
3. The three mobile storage suites can use shared adapter conformance helpers for round-trip,
   empty, and throwing behavior while leaving tour-version corruption and theme validation as
   domain-specific rows.
4. Existing status `it.each` tables in shared rules, public-match, cancellation, guest approval,
   and pre-match visibility are already the desired shape. Do not rewrite them merely for style.

## Helper, composition, and reachability map

### Web: generally layered

- `view-models/home.test.ts` proves sectioning/count rules; `SignedInHome` render tests prove the
  section and action composition.
- `view-models/public-match.test.ts` proves status/count/headline rules;
  `PublicMatchView` render tests prove public privacy, action placement, terminal-state copy, and
  roster retention.
- `view-models/authed-match.test.ts` proves summary rules; `AuthedMatchView` render tests prove RSVP,
  pending-guest, closed-copy, and attendance composition.

### Transport: distinct from mock behavior

`apps/mobile/src/lib/http-match-api.test.ts` proves client serialization and error mapping. It
should not be merged with mock behavior tests because those boundaries fail differently.

### Mobile match detail: significant composition gap

`apps/mobile/src/view-models/match.test.ts` thoroughly tests helpers used by
`apps/mobile/src/app/match/[id].tsx`, including cancellation presentation, rejoin visibility,
closed copy, host cancellation/handoff, guest approval/rejection, roster separation, role copy,
and drop-out consequences. There is no rendered match-screen suite. A helper can stay correct while
the screen fails to call it, discards its answer, or renders both terminal and pre-match sections.

**Later evidence task:** add a narrow match-screen composition harness or extract a renderable
screen body with injected data/actions. Cover at minimum cancelled terminal exclusivity, rejoin
placement, host handoff, pending-guest actions, and pre-match section gating. Do not delete the
helper tests when adding this layer; use the new composition evidence to retire only superseded
source guards.

### Mobile account/onboarding/rating: helpers exceed screen evidence

- `profile-edit.test.ts` covers form conversion, clearing semantics, validation, positions, and
  control availability, but Account and Onboarding screens are not rendered in tests.
- `rating.test.ts` covers selection and conversion rules. A source guard proves that refusal
  values gate submission, but there is no rendered rate-screen interaction test.
- Tour helpers have a source-level wiring bridge in `tour-carousel-wiring.test.ts`; the bridge is
  useful, but it is coupled to exact syntax rather than observable navigation.

**Later evidence task:** prioritize one interaction path per screen—load existing values, submit a
valid change, refuse invalid input, and prove the returned action is actually rendered or called.

### Mobile lineup: pure geometry is not gesture/screen composition

`lineup-editor.test.ts` and `formation-pitch.test.ts` cover coordinate and assignment helpers. They
do not prove that the lineup screen feeds the correct page-relative coordinates into those helpers,
disables scrolling during a drag, or submits the resulting revision. Those are exactly the class of
bugs previously reported on-device.

**Later evidence task:** retain pure geometry tests and add a gesture-adapter test plus one screen
composition test with injected measurements and a revisioned save.

### Source guards: bridge, not destination

Eleven non-database test files read source or migration text. Some are appropriate static checks:

- `packages/db/src/legacy-squad.test.ts` verifies migration literals/order/idempotence that no
  current harness executes.
- `apps/web/src/app/pitch-backdrop-token.test.ts` acts as a repository-wide token linter.

The mobile source guards exist because the current renderer cannot mount those screens. Keep them
until observable component/screen evidence exists, then retire individual guards only when the new
test covers the same mutation. Source `toContain` is not equivalent to composition: a helper may be
imported or called and its result still discarded. The stricter guards already document examples
where that happened.

## Recommended implementation order after Batch 0

1. **Fixture-only cleanup, Medium author / High review:** shared storage fakes, element traversal,
   and immutable local fixture builders. No behavior assertions removed.
2. **Runner/setup design, High author:** decide whether repeated Expo/Next mocks belong in scoped
   setup files; prove at least one real-adapter seam remains.
3. **Mobile composition additions, High author:** match detail first, then lineup gesture/save,
   account/onboarding, and rating submission. This improves confidence before any deletion.
4. **Exact-overlap removals, High/High:** RSVP source block, public assertion
   self-test, mobile action-status repeats, authenticated positive status repeats, and theme flag
   overlaps—one independent change at a time with mutation notes.
5. **Measure each change:** use Codex New's cold/warm baseline. Do not claim savings from line count
   or test count alone.

## Batch 0 handoff questions for Codex New

Before implementation begins, the other owner should confirm:

1. the 156-file non-database scope matches actual Vitest collection;
2. whether source-guard files are visible in the slow-file list or are only maintenance targets;
3. whether repeated module mocks materially affect transform/setup time;
4. which exact-overlap candidates have measurable runtime value versus clarity-only value;
5. that no proposed fixture helper crosses project boundaries or changes module mocking order.

Until those answers are tied to execution data, this report is a classification map, not a removal
plan.
