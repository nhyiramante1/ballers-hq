Status: accepted with fixes

# L4 league fixtures list — Codex OG review

**Reviewer:** Codex OG · **author:** Claude OG · **reviewed tip:**
`claude-og/fixtures-list-l4@e0d29e6` · **review branch:**
`codex-og/review-fixtures-list-l4`.

## Verdict

The L4 league list is ready. Unplayed and partly played rounds lead in round order; completed rounds
follow newest first. Each round is one bordered panel, local calendar days are headings, and fixture
rows use hairlines, crests, two-line squad names, a centred kickoff or score, and a compact venue or
result note. The league table carries the same crests and permits squad names to wrap to two lines.

The review adds the missing screen-composition witness and strengthens the behavioral evidence for
a partly played round and an explicitly supplied timezone. No production behavior changed in
review.

## Independent mutations

- Changing “a round with any unplayed fixture is open” from `some` to `every` moved a partly played
  round behind a later open round; the ordering witness failed.
- Ignoring `fixturesByDay`'s supplied timezone split two Honolulu-local fixtures across different
  headings; the local-day witness failed.
- Bypassing `roundsForList` on the competition screen failed the reviewer-owned wiring witness.
- Removing the table's `crestFor` projection failed the crest-composition witness. The same witness
  also requires both fixture-side crest marks and the two-line name settings in fixtures and table.

Every mutation was restored before the clean runs.

## Visual pass

The Expo web demo was entered through Browse as guest, switched to organising mode, and opened at
Competitions → Calvin Autumn League. The Codex in-app browser exposed a measured 319-pixel-wide
viewport, narrower than the requested 390 px pass. At that stricter width all eight table columns,
six crests, wrapped squad names, round/day headings, score pills, venues, and the forfeiting-side
note remained visible without horizontal clipping or overflow. The list read in the expected order:
Round 2 before Round 1, both beneath the next-round action and table.

## Verification

- Focused behavior and screen-wiring suites: 2 files / 28 tests passed.
- `pnpm typecheck`: all four scoped projects passed with zero errors.
- `pnpm test:release`: collection parity passed at 309 files; 309 files / 3,244 tests passed in
  171.30 seconds.
- Home/away chair check: both home-left and away-right presentations were inspected in the demo;
  accessible labels name home then away consistently. This read-only competition list does not
  grant side-specific authority.
