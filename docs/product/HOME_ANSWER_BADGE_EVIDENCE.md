Status: submitted

# Home answer badge — author evidence

## Finding

Home receives full match details after listing matches, and the shared contract carries squad
invitation responses. Neither `SquadNextMatch` nor `MatchRowCompact` presents that response: their
dashed badge is exclusively the current viewer's RSVP. The label `Not answered yet` omitted its
subject, so beside two squad crests it could reasonably be read as the opponent's invitation state.

## Correction

The shared unanswered RSVP label is now `You haven't answered`. Both Home renderers already use
that shared badge, as does the web match row, so the copy stays consistent without branching on
surface or duplicating status logic. The unanswered tone and nudge behavior are unchanged.

No opponent-response line was added. `opponentResponse` names the structurally away response rather
than a viewer-relative opponent, and neutral organiser fixtures may carry responses for both sides.
Adding a one-line status without resolving that context would replace the reported ambiguity with a
new one.

## Validation

- Shared rule, mobile badge, and web Home copy tests pin the viewer-relative wording.
- Focused validation passed: 3 files, 72 tests.
- Scoped shared, mobile, and web TypeScript checks passed; Next route types generated first.
- App JavaScript only: no native project, runtime identifier, build, deployment, or production state
  changes.

## Review boundary

Review the copy ownership and its shared consumers. Any new opponent invitation line should be a
separate viewer-relative design decision.
