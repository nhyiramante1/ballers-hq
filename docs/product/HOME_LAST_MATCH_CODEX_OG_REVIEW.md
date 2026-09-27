Status: accepted with fixes

# L6 experienced-player Home highlight — Codex OG review

**Reviewer:** Codex OG · **author:** Claude OG · **reviewed tip:**
`claude-og/home-last-match@97f0b22f` · **review branch:**
`codex-og/review-home-last-match`.

## Verdict

The L6 highlight is ready. When an experienced player has no upcoming match, Home alternates by
calendar day between their most recent finished match and a compact record. A newer player keeps
the existing how-it-works drawing. If Recent already renders the same match, or there is no past
finished match, the record is shown instead of duplicating or inventing a match.

The review fixes two presentation edges: the alternation now changes at the viewer's local midnight
rather than at UTC midnight, and a decimal rating is rounded consistently with the rest of the app.
It also adds direct evidence that both finished states are eligible and that a future-dated result
cannot become “YOUR LAST MATCH.”

## Screen read

The guest demo cannot reach an experienced-player state. The production screen composition was
therefore reviewed directly: the highlight is confined to the ready/no-upcoming branch, follows the
primary and secondary empty-state actions, uses the existing compact match row or three flexible
stat tiles, and remains above the existing Recent section. It does not displace an upcoming-match
hero or render during loading, signed-out, or error states.

## Independent mutations

- Replacing the local calendar ordinal with the UTC timestamp day made the card switch at UTC
  midnight while the represented local date was unchanged; the new boundary witness failed.
- Dropping `completed` from the eligible finished states made the completed-match witness return the
  record instead of the last match.
- Removing the past-kickoff filter selected a future-dated settled result as the last match.
- Removing rating rounding exposed `74.4` rather than the app-consistent `74` and failed the record
  witness.

Every mutation was restored before the clean runs.

## Verification

- Focused highlight suite: 1 file / 7 tests passed.
- `pnpm typecheck`: all four scoped projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 309 files; 309 files / 3,241 tests passed in
  169.06 seconds.
- Home/away chair check: not applicable. This player-owned summary reads the viewer's personal match
  list and record and makes no squad-side, chair, roster-authority, or opponent projection.
