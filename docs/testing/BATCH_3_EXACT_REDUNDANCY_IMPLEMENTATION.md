# Batch 3 exact-redundancy implementation

Program base: `425f61d75495e666ac9f913790334c384733f9ab`

Implementation owner: Codex OG, Sol High

Status: accepted by consolidated High cross-review; no correction batch required

## Boundary

This batch removes nine test cases whose evidence is either duplicated by a stronger production
test or does not execute a production failure at all. It implements five candidates already
classified in the accepted Batch 0 non-database audit:

1. remove the mobile RSVP tone source-text guard after retaining rendered component coverage;
2. remove the public-match landmark assertion's synthetic self-test after retaining both real
   production placement assertions;
3. replace the mobile copy of the shared action-status truth table and its extra `live` assertion
   with one compatibility-export identity test;
4. remove the four positive literal `authedMatchSummary.answerable` rows after retaining the
   exhaustive server-agreement table; and
5. remove the two repeated theme-store persistence matrices after retaining adapter selection and
   adapter-specific persistence evidence.

No production source, runner, collection rule, shared fixture, dependency, schema, migration, or
database test changes. No test file is removed from collection.

## Deletion accounting

| Area | Removed | Added | Net reduction | Named surviving evidence |
| --- | ---: | ---: | ---: | --- |
| RSVP primary tone | 1 source-text test | 0 | 1 | `rsvp-control.test.tsx` renders the out and non-out states and asserts the unique primary action |
| Guest-action landmark | 1 synthetic negative-control test | 0 | 1 | Real renders assert the slot is inside `<main>` and above the roster |
| Mobile action-status rule | 2 behavior tests | 1 alias-identity test | 1 | Canonical exhaustive table and `live` regression remain in shared; mobile now proves its compatibility export is that exact function |
| Authenticated web action status | 4 literal positive rows | 0 | 4 | Eight-status table derives real server status/RSVP decisions and compares the web answer; closed-copy rows remain separate |
| Theme persistence reporting | 2 repeated matrix tests | 0 | 2 | Web/default selection, secure adapter, native/default selection, and memory fallback tests each pin their relevant flag |
| **Total** | **10** | **1** | **9** | — |

The selected seven-file slice moved from 226 to 217 test cases. File collection is unchanged.

## Why the replacements preserve evidence

### Runtime behavior supersedes source spelling

The deleted RSVP guard required three implementation strings. The retained component suite calls
`RsvpControl`, inspects the returned buttons, and proves both sides of the product rule: rejoin is
the only primary action when the viewer is out, while the current selection is the only primary
action in every non-out state. It survives refactors of variable names and expression shape.

### Production placement supersedes an assertion self-test

The deleted public-match case appended a marker after already rendered HTML and demonstrated that
`indexOf` could recognize the artificial ordering. It never exercised `PublicMatchView`'s guest
slot. The retained tests render the actual slot and independently prove landmark inclusion and
placement before the roster.

### One canonical rule plus one seam assertion

`acceptsActions` is a re-export of `acceptsMatchActions`, not a mobile implementation. The shared
suite owns the exhaustive status behavior and explicit `live` regression. The new identity test
protects the only mobile-specific contract: callers importing the compatibility name still receive
the canonical function, rather than a wrapper or divergent copy.

### Agreement is stronger than repeated literals

The authenticated web suite's eight-status agreement table first proves each scenario derives the
named status, then compares the web decision with the real server RSVP decision. Four literal
positive rows restated a subset of those results. Closed-state rows remain because their non-empty
explanatory copy is separate rendering-facing evidence.

### Adapter-specific survivors replace repeated property matrices

The removed theme block repeated web `true`, secure `true`, and memory `false` after those values
were already observable in tests that also prove adapter selection or the secure-store contract.
Those focused survivors give better diagnostics and cover every production flag.

## Targeted verification

Before deletion:

```text
7 files passed, 226 tests passed
Vitest duration: 1.46s
Reported test time: 289ms
```

After deletion and after restoring mutation probes:

```text
7 files passed, 217 tests passed
Vitest duration: 1.26s
Reported test time: 320ms
```

The timings are one focused sample each and are noisy in opposite directions. This batch claims a
nine-case evidence reduction, not a material wall-time improvement.

Scoped checks passed:

- Next route type generation plus web `tsc --noEmit`;
- mobile `tsc --noEmit`; and
- `git diff --check`.

The author did not run any complete lane or release suite.

## Mutation evidence

Five temporary production mutations were applied together, executed once against the seven-file
slice, and immediately restored:

| Mutation | Retained failure |
| --- | --- |
| Give the selected `out` option the primary tone instead of rejoin | Rendered RSVP component test failed |
| Move the real guest slot after `</main>` | Landmark and roster-order production tests failed |
| Replace the mobile re-export with a behavior-preserving wrapper | Compatibility-export identity test failed |
| Make only `live` non-answerable in the web view model | Server-agreement row for `live` failed |
| Flip web/secure/memory persistence flags | Four adapter-specific/default-selection tests failed |

The probe produced nine intended failures across five files; the shared canonical rule suite and
the remaining source-guard suite stayed green. After restoration, all seven files and 217 tests
passed. `git diff` confirmed that only the five test files named in this implementation remained
modified.

## Review requirements

Deletion requires High cross-review. The reviewer must verify the survivor mapping and repeat or
challenge the mutations, especially:

- whether function identity is an appropriate compatibility contract for `acceptsActions`;
- whether any removed theme matrix killed a mutation not covered by the four named survivors; and
- whether the public landmark self-test had value beyond validating the test author's assertion
  technique.

Do not integrate this branch into `test-efficiency/program` or run the complete release suite until
the High review accepts the whole batch and a merger is explicitly designated.

## Dispatch footer

- **Next owner:** Codex New
- **Required reasoning:** High
- **Immediate action:** perform one consolidated review of the current remote head of
  `codex-og/test-efficiency-b3-exact-redundancy`, including survivor and mutation evidence
- **Following-stage blocker:** any findings return to Codex OG as one correction batch; shared-line
  integration and the single release gate remain blocked until acceptance and explicit merger
  designation

Codex New should end its review run with the same four-field footer, naming the next owner and
required reasoning rather than leaving the handoff implicit.

## Acceptance record — 2026-09-09

The owner relayed Codex New's consolidated Sol High verdict for implementation commit `26aa244`:
accepted as authored, with no correction batch required. At the confirming remote fetch, no review
branch had been published, so this record deliberately cites the reviewed implementation and the
owner relay rather than inventing a review SHA.

- **Next owner:** Codex New
- **Required reasoning:** High
- **Immediate action:** merge this accepted branch as part of the owner-designated combined
  integration in `BATCH_2_3_COMBINED_INTEGRATION_DISPATCH.md`
- **Following-stage blocker:** shared-program update waits only on completion of that combined
  integration and its single retained release-gate result
