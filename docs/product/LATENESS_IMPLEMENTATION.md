# #277 — settled lateness on day ratings

A player who committed before kickoff now receives the approved lateness deduction once,
at ratings reveal. Personal, Home and rater-page scores, public share posters and Top rated
ranking read the same settled adjustment. Explicit MVP ballots retain their own ranking.

## Calculation and evidence

The existing shared `applyLatenessPenalty` is reused: first minute free, one day point per
started ten minutes for new reveals under `2026-10-24-v2`, capped at `6 + 12/n` for at least
three valid non-self raters. Reveals recorded under `2026-10-18-v1` keep five-minute steps,
including later corrections. The baseline
is kickoff, or a declared ETA plus ten minutes. Day points convert to engine points by 49/80;
the engine floor stays 50. Current rating still uses the existing prior, confidence weights,
chronological last-ten window and display flooring.

`settledArrivalRating` takes #275's immutable first commitment, actual check-in/vouch arrival,
declared ETA and post-full-time excuse. Unknown commitment/arrival, walk-ins, no-shows,
excused arrivals and fewer than three raters receive no deduction. Raw aggregates keep full
precision. Fractional caps are shown with up to two decimals in the explanation.

## Atomic persistence without another schema migration

The existing match lock serializes reveal workers. One transaction writes:

- `rating_history.match_score`: adjusted engine aggregate, used by the current-rating engine;
- `rating.lateness.applied`: versioned event envelope containing raw engine/day aggregate,
  valid rater count, cap, actual deduction, adjusted values and the exact commitment/arrival/ETA/
  excuse evidence for each ratee;
- updated profile ratings, history movement, rating reveal and the match's reveal marker.

The raw `ratings` ballots are never edited by settlement. A retry sees the reveal marker and
cannot charge again. The existing events store is the audit ledger; no additional database
column is required. #275's migration 0040 and its main-branch snapshot remain prerequisites.

`loadLatenessAudits` reads the highest event revision for each player. Private evidence remains
in the ledger. The optional `ratingReceived.adjustment` contains only the viewer-safe numeric
explanation and is exposed only after actual reveal and the three-rater privacy threshold.
Legacy reveals with no event continue to use their existing raw presentation; there is no
production backfill or silent retroactive deduction.

## Corrections

`recomputeLatenessInTransaction` is the internal hook for an already authorized attendance
repair. It starts from the audited raw aggregate, never the previously reduced match score,
using the audit's recorded lateness rules version. It updates affected history/profile
materializations atomically and appends
`rating.lateness.corrected` with a monotonic revision, reason and previous evidence.
Unchanged retries produce no new history. Existing legacy vouch-arrival repair calls this
inside its fingerprint-guarded transaction. `recomputeRevealedLateness` wraps the same hook
for internal repair tooling and warms result cards after commit; it is not a public endpoint.
Public DTOs change with the correction, so result/podium version hashes change as well.

## Presentation

New reveals show `Late 45 min · -5` with
`Before lateness 80 · Late deduction 5 · On the day 75` on the personal card and web reveal.
Older reveals keep their recorded values. Current overall rating remains separate.
Home shows the adjusted day score and short explanation. Walk-ins show `Joined on the day`.
The existing public podium and result share posters carry the same explanation; this change
does not introduce a personal-share button or change the approved shirt/podium layouts.

## Validation and rollout

Focused validation covers the shared rating directory, mock rating/not-played/lateness paths,
the changed rating service and reveal database files, the real two-connection reveal race,
result/podium data and renderers, attendance repair/not-played regressions, and the affected
mobile personal/Home/Match screen components. The handoff evidence records the exact test
paths and package typechecks. Full-release validation belongs to Claude OG at main merge,
under the owner's updated test policy.

Visual evidence is generated from real Expo MatchScreen/HomeScreen and web AuthedMatchView,
with fictional API data at 390/1440px, plus actual ImageResponse poster renders in both themes.
Temporary preview provider/Metro overrides are removed before handoff. No physical-device,
production-account, live-database, deployment, main-push or EAS-publication claim is made.

Next owner: Claude OG. Required reasoning: high. Immediate next action: review this consumer
and run the main merge gate. Blocker/approval: owner confirmation before main publication,
live server activation or an EAS update.
