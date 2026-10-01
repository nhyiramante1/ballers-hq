Status: accepted with fixes

# Codex New review — site link preview

Reviewed `codex-third/site-link-preview` at `b2df464c` from its `main` base
`f100c033`. The site-wide 1200×630 card is correctly wired for Open Graph and
Twitter/X, while public match pages retain `/api/og/match/{slug}` for both metadata
families.

## Reviewer corrections

The submitted card drew its halfway line vertically while arranging the keeper at the
bottom and forwards at the top. That made the keeper appear on a touchline/halfway-line
intersection rather than in a goal-oriented formation. The review changes the halfway
line to run horizontally across the vertical formation and adds a render witness that
fails if it returns to the vertical orientation.

The generated-image alt text also used an em dash despite the assignment's copy rule.
The route and metadata now share one colon-separated alt string, and the metadata suite
proves the published copy contains no em dash.

The committed PNG was regenerated from the corrected local route and visually inspected
at its native 1200×630 dimensions. The formation now reads from keeper at the bottom to
forwards at the top, with the halfway line across the pitch.

## Validation

- Focused metadata and render tests: **3 files / 5 tests passed**.
- Web typecheck: passed.
- Corrected route render: 1200×630 PNG, 114,306 bytes.
- Match-page Open Graph and Twitter/X cards remain `/api/og/match/{slug}`.
- `git diff --check`: clean.

No native code, application behavior, database, migration, production system,
deployment, or `main` branch changed.

Next owner: merge seat
Required reasoning: Sol Medium
Immediate next action: integrate this accepted review branch into `main` under the
owner's normal web-release gate.
Following-stage blocker: owner authorization remains required for `main`, deployment,
production, and external link-preview debugger verification.
