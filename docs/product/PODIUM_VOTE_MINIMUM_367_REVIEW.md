# #371 independent review of #367

Reviewer: Codex Third, 2026-10-24. Author revision reviewed: `06cb7bb9`, against
base main `296a20ea`. Review branch: `codex-third/review-367`.

## Finding fixed in this round

**P2: sub-quorum scores were used as the new vote tiebreaker.** MVP voting is
independent of rating submission. Two candidates can each have three MVP votes
while one has only one or two ratings. The loader retains the raw aggregate
internally, but the public day score and ranking are unavailable below three
raters. The new comparator nevertheless used that aggregate to order the public
podium, allowing private, sub-quorum inputs to decide a visible rank.

The new-rule comparator now treats a score below `MIN_RATERS_TO_APPLY` as
unavailable, just like a null day rating. With equal votes, a quorum-qualified
rating sorts above an unavailable one. If neither rating is available, equal
votes stay joint. Qualified scores hidden by a display preference still rank
before redaction, consistently with the existing day-ranking policy.

Four unit regressions failed before the fix and passed after: zero, one and two
raters versus a qualified candidate, and two equally voted candidates with
different sub-quorum raw scores. An additional migrated-PostgreSQL test uses the
real reveal pipeline with a 3-3 MVP vote and only one rating for the higher raw
aggregate; the qualified player places first and the other score stays null.

The fix affects only the new rule. The legacy branch never consults this helper
for ordering or rank ties. No P1 blocker was found.

## Historical preservation and scope

- `revealRatings` records `podiumRule` in the existing `ratings.revealed` event
  inside its reveal transaction. The already-revealed guard exits before writing
  a new record, so a retry cannot upgrade an old match.
- The scheduled reveal job, early reveal, attendance repair and rating-window
  backfill converge on `revealRatings`. The production write-site audit found no
  other new-reveal writer. Not-played undo restores the saved reveal marker.
- Missing, unknown or absent rule payloads use the legacy selection. The original
  unit/database assertions remain. A deterministic independent comparison of
  the actual function extracted from `296a20ea` against the reviewed function
  found identical legacy outputs in 2,000 selections (seed 367, 1,000 candidate
  worlds, awarded true/false; varied votes, scores, quorum, visibility and hiding).
- `podiumCardVersion` is textually unchanged from main. Equal old DTOs therefore
  retain the same `pd7` image hash. The database test also restores the absence
  of a rule event and verifies the old version returns unchanged.
- Three votes qualifies a player for a vote place; vote count remains the first
  sort key, qualified day rating the second. Rating fills do not duplicate voted
  players. Visibility, reserved hidden places and DTO redaction retain their
  existing behavior.
- The MVP award itself remains unchanged. Other surfaces may still describe a
  joint MVP award on low/equal votes; this card only changes the public podium.
  No schema, mobile contract or native/app update is needed.

## Independent validation

Affected selection/reveal/privacy/version/parity coverage: nine files, 216 cases,
all passing after an outside-sandbox retry of the seven-case poster-version file.
Its first run could not connect curl to its disposable local HTTP server inside
the sandbox. All other affected cases passed on the first run. All four workspace
typechecks pass. Legacy comparison: 2,000 of 2,000 identical outputs.

Final fast-suite gate: 468 files / 4,178 tests pass, one fork worker outside the
sandbox. No production data,
real-account checks, main merge, deployment, PR-state change or app publication
was performed. The author's mutation report was inspected but not rerun.

Next owner: Claude New, merge seat. Required reasoning: medium. Immediate next
action: use the reviewed branch including the quorum fix and run the merge gate.
Blocker before main/publication: explicit owner confirmation under the publishing
policy. Review accepted with the quorum fix on the review branch; no P1 remains.
