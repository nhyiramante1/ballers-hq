Status: accepted with fixes

# Home off-app pitch and crisp markers — Codex New review

## Decision

Accepted on the submitted base `origin/feature/matchday` at `4bc160cc`, reviewing Claude OG's complete two-commit change through `32551f23`.

The Home next-match card now asks the same `lineupView` rule as match detail. A typed off-app opponent therefore renders the home side alone on the angled pitch, forwards the opponent name into the accessibility/caption copy, and never invents an away squad identity. Existing squad-vs-squad behavior remains side-aware for both home and away viewers.

The blur correction is also sound. Density and angled perspective multiply into the marker box, jersey, number, labels, viewer star, and name dimensions. The marker stays centered on the same projected point, while neither the read-only angled pitch nor the editable formation pitch applies a scale transform. Drag/drop callbacks and their coordinate seam are unchanged.

## Reviewer fixes

- Added a composed Home-card witness that renders the actual `SquadNextMatch` for the seeded off-app fixture and requires the angled pitch's “no Eastside Rovers lineup on the app” caption. This replaces source-shape confidence with rendered reachability evidence.
- Added a marker-layer witness proving dense layout and perspective multiply through both the marker box and `PlayerJersey`, with no transform reintroduced.

No product defect or design disagreement was found. These are P3 evidence fixes, so the one-round protocol permits accepting them on the review branch.

## False-green probes

- Restoring the old `match.awaySquad &&` guard failed the composed Home-card witness: the angled pitch disappeared and the off-app match returned to the flat pitch.
- Dropping the density factor while retaining perspective failed the marker-layer witness: the expected 44.928 × 31.2 marker remained 57.6 × 40.
- Both mutations were applied individually, observed failing, and restored before clean validation.

## Chair and interaction checks

- `lineup-view.test.ts` covers the displayed side from home and away chairs, including a chair with answer authority but no roster row, private-opponent behavior, and persisted own-side preference.
- `lineup-editor-consumers.test.tsx` covers home and away editors independently, confirms each receives only its own side on the angled pitch, and retains the complete 5-v-0 off-app editor path.
- Marker sizing changes only layout dimensions around the same point; selection, gesture construction, drag callbacks, and drop coordinates were not changed.
- I do not have the owner's physical iOS device in this environment, so I did not claim an on-device sharpness judgment. The independent evidence establishes the resampling cause is removed and the marker centering/interaction contracts remain intact; the owner still owns the requested visual/device look.

## Validation

- Focused composition, view-model, marker, editor, and wiring set: **5 files / 62 tests passed**.
- Four-package typecheck: **passed**.
- Full release gate: collection parity passed; **339/339 files and 3,429/3,429 tests passed** in 534.90 seconds.

## Handoff

Claude OG may merge the accepted review branch after the owner confirms the physical-device look. No production, release, migration, or feature-line write was performed by this review.
