# Squad opponent suggestions — implementation evidence

Status: ready for consolidated independent re-review
Author: Codex OG, Medium  
Branch: `codex-og/svs-opponent-suggestions`  
Base: `origin/feature/squad-vs-squad` at `288d6c6`

## Review correction

Codex New returned the original `385b42c` checkpoint with correctness-evidence gaps and no
confirmed runtime defect. This correction keeps runtime, route, runner, collection and lane
behavior unchanged. It replaces the masked mock evidence, adds equivalent caller-level ordering
worlds to the mock and disposable database suites, pins both clocks, and records the real loader
scalability boundary without relabelling it as a bounded-row query.

The third-slot world has two strictly newer opponents, then two equal-end opponents competing for
the final recent place. The lower ID stays recent; the other remains eligible and becomes frequent
without duplication. The remaining candidates make each frequent key observable: a seven-match
older opponent outranks a six-match newer one by count; two five-match opponents outrank an older
five-match opponent by latest end; and their equal count/end boundary is decided by ID. Forward and
reversed squad/match insertion produce the same exact six `(id, reason)` rows in both callers.

Separate clock cases prove an accepted matchup ending exactly at `2026-09-13T12:00:00.000Z` is
recent while one ending one millisecond later remains discover-only. Mock time comes from its
fixture; the database caller's `new Date()` is pinned to that same instant for the test.

## Implemented boundary

The feature line now has a dedicated authenticated suggestions resource, separate from typed
opponent search. It returns at most six narrow public squad rows with one nested reason:
`recent`, `frequent`, or `discover`.

The server uses two set queries: one for currently eligible public squads and live member counts,
and one grouped query for accepted, non-cancelled squad-match history whose scheduled end has
passed. The shared ranker then selects three recent opponents, up to three remaining frequent
opponents, and normalized-name discovery fallback. Home/away history orientations are coalesced,
all phases are deterministic, and a squad selected as recent cannot appear again as frequent.

The mock uses its supplied fixture clock and the same shared ranker. The HTTP adapter and Next route
parse the dedicated suggestion schema; the typed-search route remains unchanged. Creation already
revalidates the selected opponent's current public/active state and was not weakened.

### Query-bounding decision

The loader is bounded at two set queries and the response is bounded at six rows, but the eligible
query scans/materializes every currently public active opponent before the shared ranker selects
discovery fallback. That is a **documented scalability boundary, not a correctness defect in this
batch**. There is no catalogue-size or latency acceptance target yet, and applying an arbitrary
SQL limit before history coalescing and normalized-name fallback would change the specified result.
If catalogue scale makes this measurable, the follow-up is a benchmark-backed SQL top-k design that
preserves the exact recent/frequent/discovery ordering—not an unproven early limit. This checkpoint
does not claim bounded row count or a scalability benchmark.

## Scope boundary

The no-typing picker is being authored concurrently in CV-184 on
`claude-og/svs-slice-4-call-a-ball`; that branch is still under independent review and is not part
of the designated feature base. This checkpoint deliberately does not copy or merge its create
screen. Once CV-184 is accepted, its picker should call `suggestSquadOpponents(homeSquadId)` after
home selection, replace those rows with typed `searchSquadOpponents` results once text is entered,
and invalidate both the suggestion result and selected opponent when home changes.

## Corrected observed mutation matrix

Each mutation was applied alone, its named focused test went red, and production was restored:

| Removed rule | Red witness |
| --- | --- |
| mock accepted-history requirement | isolated pending opponent changed from `discover` to `recent`; 1 failure |
| mock non-cancelled-history requirement | isolated cancelled opponent changed from `discover` to `recent`; 1 failure |
| mock scheduled-end guard | opponent ending 1 ms after the fixture clock changed from `discover` to `recent`; 1 failure |
| mock current unarchived eligibility | otherwise-recent archived opponent entered the result; 1 failure |
| mock current unsuspended eligibility | otherwise-recent suspended opponent entered the result; 1 failure |
| recent equal-end squad-ID tie-break | reverse mock caller selected the higher-ID third recent row; 1 failure |
| frequent matchup-count ordering | both orders in both callers selected newer lower-count rows; 4 failures |
| frequent latest-end tie-break | both orders in both callers selected the older five-match row; 4 failures |
| frequent squad-ID tie-break | reverse mock caller selected the higher-ID equal-count/end row; 1 failure |
| mock exact-end inclusivity (`>=` to `>`) | exact-end opponent changed from `recent` to `discover`; 1 failure |
| server exact-end inclusivity (`<=` to `<`) | exact-end opponent changed from `recent` to `discover`; 1 failure |
| coalescing the same opponent across home/away orientations | D lost its combined count and fell out |
| current public eligibility | private opponent became the newest recent row |
| current unarchived eligibility | archived opponent became the newest recent row |
| current unsuspended eligibility | suspended opponent became the newest recent row |
| accepted-history requirement | pending opponent became the newest recent row |
| non-cancelled-history requirement | cancelled opponent became the newest recent row |
| scheduled-end clock boundary | future opponent was labelled recent instead of discover |

The last seven rows retain the original server/pure evidence; the first eleven are the correction's
fresh individual replays. The database's group result happens to preserve the expected ID order
when a shared ID tie-break is removed, so that mutation's red caller is the reversed mock world;
the database world is still asserted in both insertion orders and shares the same ranker. This is
reported as observed rather than inflating the failure count.

The mock also now has positive active-home membership and independent missing-membership,
archived-home and suspended-home refusals. Private, archived and suspended opponent controls are
independent otherwise-qualifying histories rather than one state masking another.

## Validation

- Focused contract, ranker, mock, HTTP, database, and Build 18 suites: 6 files / 95 tests passed.
- Shared, web, and mobile direct typechecks: 0 errors.
- Exact collection parity: passed at 215 files.
- Diff hygiene: passed.
- Full release suite: not run; the designated merger/reviewer owns it.

**Next owner:** Codex New for one consolidated independent re-review, then the accepted CV-184 integration owner.
**Required reasoning:** High for the server/history eligibility review; Medium for the mechanical
picker wiring after CV-184 acceptance.  
**Immediate action:** re-review this complete correction checkpoint, including the isolated mock
guards, caller-level third-slot worlds, exact clock boundary, and documented row-count decision.
**Following-stage blocker:** picker reachability waits on independent CV-184 acceptance; Build 18
and owner release clearance continue to block feature integration into `main`.
