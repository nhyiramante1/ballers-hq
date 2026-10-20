# Squad summary loading

Board #310. Branch `codex-third/squad-summaries`, based on main `63b8cc21`.

## Request budget

The Squad tab keeps `MatchSummary[]` and a separate detail map keyed by match id. `squadMatchSections` is the single selection function used by rendering and `squadDetailIds`; there is no second definition of the squad's next match.

Each load retains the existing squad selection, members-first publication, focus cleanup and refresh tracker. List and viewer requests start together while members load. Only the selected squad's next match then gets `getMatch`. Accepted results replace both summaries and the held detail map; late or unfocused loads cannot overwrite them.

| Request per load | Before | After |
| --- | --- | --- |
| `listMySquads` | 1 | 1 |
| `listMatches` | 1 | 1 |
| `me` | 1 | 1 |
| `listSquadMembers` | 1 when selected | 1 when selected |
| `getMatch` | Every listed match, including history and other squads | 0 or 1, only the selected squad's next match |

These are per-loader-invocation counts, not a claim about React mounting, effect replay or the number of queries inside a server endpoint. Existing focus/selection reload scheduling is unchanged. There is no new polling or caching policy.

## Consumer audit

| Consumer | Required data | Source |
| --- | --- | --- |
| Next/upcoming/recent selection | Squad identities, status, kickoff | Summaries through `squadMatchSections` |
| Phone `SquadNextMatch` | Players, lineup, counts, viewer | Held next detail, looked up by id |
| Answered / Ping eligibility | Next players and next viewer capabilities | The same held next detail |
| Ping write target and notice | Next id, title, venue | Next summary |
| Upcoming/recent `MatchRowCompact` | Titles, crests, schedule, counts, RSVP/rating marks, final result | Summary |
| `SquadWideContext` | Compact next row and squad membership totals | `MatchSummary`, plus squad/member data |
| Squad selector, records and member rows | Squad and membership data | Existing squad/members endpoints |

If the selected next summary has no matching held detail during a squad switch, the phone card shows a loading indicator rather than inventing an empty state. Ping is unavailable until the matching detail exists; another match's players can never stand in for it.

## Hidden dependency found during the audit

Although `MatchRowCompact` already accepted `MatchSummary`, its result formatter optionally reached through `lineup.teamColours`. With only summaries, a completed in-squad score would silently change from "Black 3-1 White" to "Team A 3-1 Team B".

The summary contract therefore gains optional, nullable `resultTeamColours`. Both server and mock summary projections include only those two colours for final in-squad results, using the detail already loaded by the list endpoint. No extra query, player list or lineup is exposed. The mobile formatter reads this field, with the existing detail-lineup fallback. Named-opponent and squad-vs-squad results do not need it.

This additive server field should ship with the mobile optimization. Older clients ignore it. A newer client talking to an older server still renders the score, but cannot recover kit names from an old summary and falls back to Team A/B. No database migration or native configuration change is involved.

## Regression evidence

- Loader tests invoke the screen's actual focus/refresh callbacks with API spies: 0, 40 and 500 historical matches all cost at most one detail per load. History-only and no-squad cases fetch no detail. Deferred responses prove members publish before detail, newer loads win and blur invalidates pending work.
- The Members screen is rendered with schema-stripped summaries plus a separate detail map. Only unanswered members get Ping; missing or mismatched details do not create false unanswered markers.
- Agreement tests compare schema-stripped API summaries with their details: section picks at kickoff/recent boundaries, actual compact-row markup and wide-context markup. Default/review fixtures cover completed, revealed and squad-vs-squad matches. A staged final in-squad result proves actual kit names survive without `players` or `lineup`.
- The existing production result database test now checks that `service.list` carries the two kit colours while omitting players and lineup. It runs against local PGlite, not Neon.

Validation: 36 focused tests passed across 7 files; all 3,841 fast tests passed across 430 files; the targeted local result database suite passed all 44 tests. Mobile, web, shared and database workspace typechecks passed. Test collection parity passed across 488 files, and `git diff --check` passed.

The reviewer runs the full merge gate. Production request ratios, Neon sleep time and compute use were not measured here; those require deployment and observation. The separate Home polling work is outside this branch.
