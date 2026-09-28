Status: accepted

# Codex Third review — L5 competition format identity

**Reviewed:** `claude-og/competition-identity-l5` @ `39102257`  
**Base:** `feature/matchday` @ `25465159`  
**Review branch:** `codex-third/review-competition-identity-l5`  
**Reasoning:** Sol medium, as dispatched

## Decision

Accepted with regression coverage added on the review branch. The New competition choices now give
League a standings emblem, Knockout a trophy, and Single match a pitch/football emblem. The mapping
uses `SymbolView`'s typed iOS, Android, and web names, and the decorative symbols stay outside each
card's spoken accessibility label.

## Independent evidence

- Product diff: two files, 33 insertions and two changed lines; no unrelated behavior or native
  dependency change.
- Mobile TypeScript compilation passed.
- The real Expo fictional-organiser demo reached **New competition** and rendered the League and
  Knockout emblems inside their 48 px circular treatments. The Single match pitch glyph was present
  in the rendered accessibility tree and its card remained reachable below the two illustrated
  formats.
- The controlled browser exposed its established narrow phone column rather than an exact 390 px
  viewport override. The format heading, emblem, copy, chevron, standings art, and knockout art fit
  without horizontal clipping or overlap at that layout.
- Added source-boundary coverage for all three platform mappings, all three New competition call
  sites, and decorative accessibility behavior.
- Restored focused result: **1 file / 3 tests passed**. Removing Single match's emblem made the
  intended all-three-formats witness fail (**1 failed / 2 passed**); restoring it returned the file
  to green.

No API contract, database schema, migration, native configuration, production data,
`feature/matchday`, or `main` state is changed by this review.
