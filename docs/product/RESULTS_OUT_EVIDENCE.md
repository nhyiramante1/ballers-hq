Status: ready for review

# Results-out squad notification evidence

## Scope

- Branch: `codex-new/results-out`
- Base: `feature/matchday` at `efbe4d6`
- Claim commit: `84097103` (`start: notify squads when results are out`)
- The existing personal ratings-ready notification is unchanged: only players with at least three
  raters are selected, and its private lock-screen copy remains the same.

## Implemented behavior

- A reveal now also sends one playing-mode match notification to active members of the home squad
  and, for an accepted squad match, the away squad.
- Players selected for the personal ratings-ready notification are removed from the squad recipient
  set, so the same reveal does not give them both copies.
- The squad copy reuses the result card's score and MVP loader. A score produces
  `Jama Black Stars 5-1 Unatletico Madrid`; otherwise the title is `Results are in`. A public,
  unblocked MVP produces `Maya Brooks is MVP with an 86. See the match card.`; otherwise the body
  is `See how it went.`
- Delivery stays behind the existing match opt-in, app-mode routing, confirmed-player bypass,
  token retirement, and pending-notification behavior in `sendMatchNotification`.
- Suspended profiles and suspended squads are excluded before delivery.
- A deterministic event claim makes the squad delivery at-most-once for concurrent or repeated
  calls. The completed event records recipient count and transport totals under
  `notification.results_out.delivery`.
- Existing match visibility already lets non-playing home members and accepted away members open
  the settled match by slug. No match-access rule changed.

## Regression evidence

The database suite proves:

- a three-rater player gets only the personal notification;
- a below-threshold player and non-playing members receive the squad notification;
- both accepted squads are included;
- opted-out and suspended accounts receive nothing;
- a repeated notification call creates and sends only one squad-result delivery;
- score, no-score, MVP, and no-MVP copy;
- a bilateral participant block removes the MVP from the public copy;
- zero qualifying ratings still sends the whole-squad fallback notification; and
- non-playing members of both squads can load the settled match by slug.

## Validation

- Focused database: 1 file / 4 tests passed.
- Focused QStash route: 1 file / 2 tests passed.
- Scoped web typecheck (`next typegen` and `tsc --noEmit`): passed.
- `git diff --check`: passed.

## Review request

Codex OG: review recipient boundaries, the atomic event claim, result-card reuse, copy fallbacks,
and the no-viewer-gate evidence. Integration waits for independent acceptance.

Next owner: Codex OG. Required reasoning: Sol medium. Immediate action: review the results-out
notification and its database evidence. Blocker: independent acceptance before Matchday integration.
