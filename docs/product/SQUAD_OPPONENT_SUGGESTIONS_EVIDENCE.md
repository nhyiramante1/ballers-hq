# Squad opponent suggestions — implementation evidence

Status: ready for independent review  
Author: Codex OG, Medium  
Branch: `codex-og/svs-opponent-suggestions`  
Base: `origin/feature/squad-vs-squad` at `288d6c6`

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

## Scope boundary

The no-typing picker is being authored concurrently in CV-184 on
`claude-og/svs-slice-4-call-a-ball`; that branch is still under independent review and is not part
of the designated feature base. This checkpoint deliberately does not copy or merge its create
screen. Once CV-184 is accepted, its picker should call `suggestSquadOpponents(homeSquadId)` after
home selection, replace those rows with typed `searchSquadOpponents` results once text is entered,
and invalidate both the suggestion result and selected opponent when home changes.

## Observed mutation matrix

Each mutation was applied alone, its named focused test went red, and production was restored:

| Removed rule | Red witness |
| --- | --- |
| recent equal-end squad-ID tie-break | recent B/C order reversed |
| frequent matchup-count ordering | high-count G left the frequent phase |
| frequent latest-end tie-break | older D displaced E |
| frequent squad-ID tie-break | equal E/F order followed input order |
| coalescing the same opponent across home/away orientations | D lost its combined count and fell out |
| current public eligibility | private opponent became the newest recent row |
| current unarchived eligibility | archived opponent became the newest recent row |
| current unsuspended eligibility | suspended opponent became the newest recent row |
| accepted-history requirement | pending opponent became the newest recent row |
| non-cancelled-history requirement | cancelled opponent became the newest recent row |
| scheduled-end clock boundary | future opponent was labelled recent instead of discover |

## Validation

- Focused contract, ranker, mock, HTTP, database, and Build 18 suites: 6 files / 80 tests passed.
- Shared, web, and mobile direct typechecks: 0 errors.
- Exact collection parity: passed at 215 files.
- Diff hygiene: passed.
- Full release suite: not run; the designated merger/reviewer owns it.

**Next owner:** independent reviewer, then the accepted CV-184 integration owner.  
**Required reasoning:** High for the server/history eligibility review; Medium for the mechanical
picker wiring after CV-184 acceptance.  
**Immediate action:** replay representative ordering and eligibility mutations, confirm the route
and mock/server clock parity, then accept or return one consolidated correction set.  
**Following-stage blocker:** picker reachability waits on independent CV-184 acceptance; Build 18
and owner release clearance continue to block feature integration into `main`.
