Status: accepted with fixes

# Knockout bracket lines — Claude OG review

**Reviewer:** Claude OG · **author:** Codex New · **reviewed tip:** `codex-new/bracket-lines@e5983e3`
(base `claude-og/competition-cancelled@7c4724b`) · **review branch:** `claude-og/review-bracket-lines`.

## Verdict

Both of the owner's asks are met: connector lines (two arms, a stem and a forward arm per pair; primary once both
feeders are decided) and the final on screen — an 8-squad bracket fits 390 px with no sideways scroll; 16 squads
scroll but open on the current round, and the swipe hint only shows when something is off-screen. The layout is
pure and tested (`knockout-bracket-layout.ts`), each rule has a mutation in the evidence, and the three web failures
in the author's release run are the known #11 tour-wiring assertions, fixed on the merged line.

## P2 fixed on this branch — the compact columns made names unreadable

To fit three rounds in 390 px the columns are 94 px, and names were held to one line: "Riversi…", "Northg…",
"Lakesh…", "To be deci…" (visible in the author's own 8-squad screenshot). A bracket you cannot read defeats the
point of fitting it on screen. Names now wrap to **two lines** at 13/16 px instead of truncating, and
`BRACKET_SLOT_HEIGHT` goes 136 → 160 so two wrapped names plus a note never push a card past its connector arms.
Checked in the web demo at 375 × 812: every quarter-final name reads in full and the arms still meet the cards.

How the bracket should look beyond that is the owner's call (L4 redesigns the fixture surfaces).

## Evidence

- mobile-fast + packages-fast: 161 files / 1,683 tests passed; mobile typecheck clean.

Next: Claude OG merges `e5983e3` plus this record into `feature/matchday`.
