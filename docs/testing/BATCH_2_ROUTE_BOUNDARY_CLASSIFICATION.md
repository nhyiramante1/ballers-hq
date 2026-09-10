# Batch 2 route-boundary classification

Program commit: `425f61d75495e666ac9f913790334c384733f9ab`

Audit owner: Codex OG, Sol Medium

Status: classification complete; no test, fixture, runner, or product change authorized

## Scope

This audit covers eleven ordinary web HTTP route suites and 31 tests:

- blocks;
- match check-in;
- generated and manually saved lineups;
- rating submission;
- the profile read/update route;
- moderation-report creation;
- player read/list routes;
- public-match projection;
- squad rename/archive; and
- squad visibility.

Account deletion, squad leave, and both QStash suites are excluded. Their central evidence is
failure ordering, durable-write boundaries, external signatures, or notification scheduling, so
they belong in a separate High-risk orchestration review rather than a mechanical route batch.

This is a source classification and one targeted timing sample. It does not authorize test
deletion, cross-file fixture extraction, changed mocks, changed collection, or changed route
semantics.

## Scoped timing evidence

Command:

```powershell
.\node_modules\.bin\vitest.cmd run --project=web-fast <the eleven files above>
```

Result on 2026-09-08:

| Measure | Result |
| --- | ---: |
| Files | 11 passed |
| Tests | 31 passed |
| Vitest duration | 2.38s |
| Aggregate reported test time | 856ms |

This is one warm, focused sample rather than a benchmark series. It establishes that the whole
slice is already small relative to the accepted 105.1s Batch 1 release wall time. Maintenance and
false-green risk, not a claimed material release-time saving, therefore govern the decisions
below.

## Candidate classification

`Keep` means the apparently similar evidence protects a distinct boundary. `Mechanical` is a
possible Medium implementation after review. `High` means the change would alter evidence or
shared fixture architecture and must not be implemented in this profile.

| ID | Location and evidence | Duplication or gap | Decision |
| --- | --- | --- | --- |
| ROUTE-01 | `blocks/[userId]/route.test.ts` — session owns blocker identity, the path owns the blocked identity, and the response exposes the public block projection | Similar authority shape to report creation | **Keep.** It protects a different subject/object pairing and response contract. Similar names would not prove this route remains reachable. |
| ROUTE-02 | `moderation/reports/route.test.ts` — route substitutes the session reporter for a forged body field | Appears to overlap the direct `createModerationReportInput` schema assertion | **Keep both.** The schema test proves public-input stripping; the route test proves session authority reaches the service. Either mutation can fail independently. |
| ROUTE-03 | `matches/[id]/checkin/route.test.ts` — skipped-verification metadata survives service composition and response parsing | `createMockApi()` is constructed twice in each setup to obtain one schema-valid detail | **Mechanical candidate, low priority.** Replace the double construction with one locally created API instance. Do not replace the detail with a partial object unless High review proves schema coverage survives. |
| ROUTE-04 | `matches/[id]/checkin/route.test.ts` — title and assertion cover only response metadata | It does not assert that authenticated user, parsed match id, and parsed location reach `checkIn` | **High evidence gap.** Add exact composition evidence only if this route is selected for a semantic batch; the current response assertion remains valuable and is not a deletion candidate. |
| ROUTE-05 | `lineup/generate/route.test.ts` — generation receives match, host, and revision | Test title also claims generation happens before the stored detail read, but invocation order and returned body are not asserted | **High evidence gap.** A later semantic batch may assert invocation order and stored-detail serialization. Status plus two call assertions do not kill a reversed-order or wrong-response mutation. |
| ROUTE-06 | `lineup/route.test.ts` — valid save reaches the service with the complete assignment input | It constructs a full fixture only to make the post-save `get` parse, while never asserting that read or the response body | **High evidence gap before simplification.** First prove the stored-detail read/response behavior or deliberately narrow the test's claim in review; do not remove the fixture as merely unused. |
| ROUTE-07 | `lineup/route.test.ts` — duplicate assignments return 422 before saving | Similar invalid-body shape to rating, rename, and visibility tests | **Keep.** Duplicate-player identity is a lineup-specific cross-item invariant, not another spelling of scalar schema rejection. |
| ROUTE-08 | both lineup route suites — identical DB/auth/match-service mocks and fixture lookup | Strong local duplication across sibling files | **High fixture candidate.** A small schema-valid match-detail builder could reduce drift, but a shared mock changes both suites' failure surface. Require High design/review; do not globalize route mocks. |
| ROUTE-09 | rating route success — auth, two path IDs, parsed body, service call, and serialized contract response in one execution | Many assertions, but all belong to one composition path | **Keep cohesive.** Splitting would repeat setup without adding an independently reachable behavior. |
| ROUTE-10 | rating route invalid stars — 422 and no service call | Similar pre-service rejection to other routes | **Keep.** It protects the rating grid at the transport boundary; shared-schema unit tests cannot prove the handler still invokes that schema. |
| ROUTE-11 | `me/route.test.ts` — exported `PATCH` exists | Looks weaker than the adjacent behavioral tests | **Keep.** It independently kills the historical missing-handler mutation: deleting the export also deletes the reachability that service tests cannot observe. |
| ROUTE-12 | profile update valid/invalid onboarding version in one test | Two input partitions share a test and require a mid-test mock reset | **Mechanical candidate for diagnostics, not speed.** Convert to named valid/invalid cases only if it can preserve the positive service argument and negative non-reachability without hidden state. A split may increase test count, so it is not a runtime priority. |
| ROUTE-13 | profile invalid positions: too many entries and duplicate entries | Same 422/no-update outcome | **Keep named partitions.** Cardinality and uniqueness are distinct contract mutations. A table may reduce lines but would not improve collection or runtime materially. |
| ROUTE-14 | player listing: absent squad, present squad, trimmed query, and one-character query | Repeated request/service setup suggests a table | **Keep separate behaviors; optional local table only.** These rows distinguish scope parsing, normalization, and the early-return reachability guard. Do not combine them with GET-by-id or GET-me evidence. |
| ROUTE-15 | public match route — optional viewer reaches the visibility projection | Response status is asserted, but body/schema behavior is not | **Keep the viewer-seam test; High evidence gap for serialization.** A later semantic batch may add a projection response assertion. Do not treat an authenticated player-detail test as its substitute. |
| ROUTE-16 | squad rename invalid input and squad visibility invalid input | Both produce 422 before their service | **Keep both.** They invoke different public schemas and different mutation services. Cross-file parameterization would obscure route ownership. |
| ROUTE-17 | squad visibility success and idempotent update | Shared request construction; success proves notification while idempotent proves non-reachability | **Mechanical candidate:** use a file-local request builder. **Keep both tests:** positive and negative notification reachability are complementary, not duplicate. |
| ROUTE-18 | squad resource valid rename and archive | Both authenticate, parse one path id, and return a squad | **Keep both.** Different HTTP verbs reach different mutations and authority contracts; consolidating them would reduce diagnostics without reducing expensive setup. |

## Recommended next implementation boundary

The evidence does not support deleting any test in this slice. It also does not support a broad
route-test helper: the measured slice is cheap, and global mocks would couple otherwise independent
route boundaries.

If the program chooses a Medium mechanical pass, keep it intentionally small:

1. construct one mock API per check-in setup instead of two (`ROUTE-03`); and
2. add only a file-local visibility request builder (`ROUTE-17`).

Those edits improve clarity but are unlikely to move release wall time measurably. They should be
batched together as one reversible route-fixture cleanup and validated with only the affected
files plus the scoped web typecheck.

The higher-value follow-up is a single High route-composition batch covering `ROUTE-04`,
`ROUTE-05`, `ROUTE-06`, and `ROUTE-15`. That batch should add or correct composition evidence as
one review unit, then decide whether the sibling lineup fixture can safely be simplified. It must
not begin while the agent remains on Medium.

## Explicit non-candidates

- Do not consolidate authentication assertions across routes. Authentication can be present while
  a handler still supplies the wrong session identity to its service.
- Do not replace response assertions with service-call assertions. They kill different schema and
  serialization mutations.
- Do not replace route validation tests with shared-schema tests. The route tests prove the schema
  remains wired before the mutation service.
- Do not merge success and rejection cases solely because their request constructors match.
- Do not infer redundancy from route or test names.

## Exit state

The requested 10–20 candidate range is satisfied by 18 classified records. The selected slice has
targeted green execution evidence, no collection or runner behavior changed, and no test was
deleted or edited. Further mechanical work requires an accepted implementation boundary; the four
composition corrections and any shared lineup fixture require High.
