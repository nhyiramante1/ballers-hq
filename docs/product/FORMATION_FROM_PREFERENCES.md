# #352 Formation choice follows preferences

Author Codex OG, high, 2026-10-22. Base main50af7f1f; codex-og/formation-from-preferences.

## Result and constraints

The exact reported six-player case is now A: Seshie GK, Nana MID, Mante FWD; B: Michel
MID, Gura/Tjay FWD. Both old reproducer assertions failed before the patch; now zero
unlisted assignments versus two before. Fixed squad sides remain fixed.

The existing slot-assignment dynamic program now evaluates a bounded set of terminal
line counts in the same memo. Its cost first minimizes declared players in unlisted
positions, then secondary rather than primary choices, then legacy squared-distance
displacement. The integer weights dominate all lower-priority costs combined. Neutral
players add no first/second/unlisted penalty. Shapes are tried default-first and only
a strict improvement replaces the winner, so exact ties preserve the existing shape.
Player-id sorting, canonical position order and contiguous ordinals remain deterministic.

For sides up to11, alternatives enumerate line-count compositions. Tiny groups may omit
an outfield line. With5+ outfielders, each outfield line has at least one player; alternatives
cap a row at min(5,ceil(outfield/2)+1). The default shape is always admissible; sides larger
than11 retain the existing scalable shape rather than introducing unbounded shape search.
These limits keep shapes football-like and avoid one-row crowds while including the
requested three-a-side GK/MID/FWD and MID/FWD/FWD. They are deliberately explicit for review.

GK rule is unchanged: exactly one slot if someone on that proposed side lists GK, none
otherwise; only listed keepers may occupy it. A def/GK player can therefore still be the
keeper. Two listed keepers do not create two goal slots.

Team balancing retains its existing snake draft/equal-count swap pass and
abs(totalA-totalB)+2*(legacyPreferenceCostA+legacyPreferenceCostB) objective. Shape/slot
selection happens within each proposed side during that same pass, not a new team splitter.
Automatic refills choose the same adaptive target slots; preserved slots are retained where
available. Controller preservation uses the unchanged extendManualLineup path, including
deliberate bench IDs and controller ordinals. Actual server/manual ownership regressions pass.

Server generation/automatic refresh and mock call the same shared fillLineupFormation.
No service production code, network/database query, contract, native config or dependency
was added. Existing renderers already draw rows from slots and handle the new shapes.
Only renderer tests changed, not rendering code. No EAS publish/runtime override performed.

## Checks actually run

- Focused160 tests in5files: packages/shared/src/lineup/index.test.ts,
  packages/shared/src/lineup/preference-shapes.test.ts, packages/shared/src/mock/lineup.test.ts,
  apps/mobile/src/components/lineup/angled-formation-pitch.test.tsx,
  apps/web/src/server/lineup/service.database.test.ts. maxWorkers2.
- Shared, db, mobile and web typecheck PASS. Next route type generation completed.
- Fast suite only: packages-fast/mobile-fast/web-fast, maxWorkers2:464files/4147tests PASS.
- No test:release, plain whole-suite Vitest or whole database-suite run.
- Existing tests that pinned forced shapes now assert primary choices; reachability,
  keeper eligibility, neutral defaults, roster limits, old seven-player issue and controller
  invariants remain covered. New tables cover2-11, roster permutations, refills, priorities,
  no duplicate slots, ordinals, manual bench/placement preservation, and geometry.
- Real database and mock generation independently match the shared candidate assignments
  for a six-player preference roster. No live database was touched.

## Visual evidence and limits

Actual FormationPitch and its production assets rendered through isolated Expo web fixture
at http://localhost:8152, using computer-use.393x852 captures:

- assets/preference-shapes/before-flat-393.png
- assets/preference-shapes/after-flat-393.png
- assets/preference-shapes/after-angled-393.png

Before renders the frozen pre-fix assignments for the exact reported roster; after uses the
new shared function on that roster. The controls and six-player diagnostic copy are QA-only,
not shipped UI. Fixture source lives outside the product tree in sibling formation-shape-preview.
No production Metro/package edits, installs or shared dependency-link repoints. The isolated
preview uses its own new node_modules link to existing dependencies; it is not a publish folder.
The tool initially failed on IPv4 (server bound IPv6 localhost) and a missing QA asset alias;
both were corrected outside product source. Final browser has no console errors.
No on-device capture, physical-player placement, latency/production CPU measurement, app
fingerprint measurement or deployment is claimed. Native inputs are unchanged in this diff.

Next owner: Claude OG. Required reasoning: high. Immediate next action: independent review
of shape limits/priority semantics, unchanged balance/manual ownership, and screenshots.
Blocker before main/publication: acceptance, merge-seat full gate, separate owner approval;
owner app publication afterward. No review wake/message sent.
