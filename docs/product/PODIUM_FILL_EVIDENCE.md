Status: ready for review

# #246 — complete podium places, one visible scale

Author: Codex New · medium. Branch `codex-new/podium-fill`, exact assigned base
`feature/matchday@0c791ce1`. Start checkpoint `04b25b80`.

## Implemented rule

The accepted #244 reveal/privacy rules remain. When the MVP vote ranks fewer than three
players, those voted players retain priority and rank. Remaining slots now take the highest
qualifying day ratings, skipping everyone already placed. A rating fill must still be public,
verified, attended, unblocked, and meet `MIN_RATERS_TO_APPLY` (3). A higher day rating cannot
displace the voted MVP or a voted runner-up. No fourth place is added, no duplicate appears.
Each public render player carries a `source` caption: `MVP vote` or `Top rated`.

The card's heading stays `MVP vote` when votes lead. Individual captions under each shirt
identify the rating-based fills. The reviewed shirt artwork, palette, panel, tier sizes and
header stay unchanged; the caption adds a small row above each tier. If there are no other
qualifying players, the existing empty-place treatment remains. Below-threshold day values
are not displayed even for voted players. Vote and rating ties retain joint competition ranks.

Privacy exception intentionally retained: a hidden voted place is reserved rather than
promoting another person to a false MVP or disclosing the hidden player. Such reserved slots
are not backfilled; ordinary visible voted places receive all qualifying available fills.
No profile visibility, suspension, block, quorum, reveal, migration or ballot semantics change.

## App/server parity and scale coordination

At the assigned base `MatchRevealBlock` already renders the exact versioned server podium
PNG. It has **no separate inline podium-ranking algorithm**. Therefore the same new image,
place sources and rating scales reach the app and sharing together; no duplicate app ranker
was introduced. The app component regression pins the `pd3` URL and a single server image,
with no placeholder or hardcoded mock-player fallback in the inline markup.

Coordinated with Codex Third on board #245 before editing:

- Day ratings keep the app's existing per-rating engine-to-stars, average, then /10 conversion.
- Current overall keeps its stored/public raw rating unchanged, but **displays raw overall / 10**
  to one decimal: `86` becomes `Current 8.6 / 10`. Both metrics and the footer name `/ 10`.
- Third owns the result-card and personal/Home scale work. This branch owns podium only.
- No shared schema field or raw rating value was rewritten to a different unit.

`pd3-<sha256>` bumps the renderer namespace, so old `pd2` images do not remain the current URL.
The per-place source enters the fingerprint. Exact-version immutable caching remains, old
version requests are no-store, and current overall/day/qualifying roster changes alter the URL.

## Evidence and validation

- [Actual route: one voted player plus two rating fills, dark](assets/podium-fill/podium-dark.png)
- [Actual route: one voted player plus two rating fills, light](assets/podium-fill/podium-light.png)
- [Reference-input dark render](assets/podium-fill/approved-option-a-dark.png)
- [Reference-input light render](assets/podium-fill/approved-option-a-light.png)

All are generated locally by the real ImageResponse renderer. Route images use disposable
PGlite fixtures, **not the live EZ DUB match**. Reference images retain the fictional #244
design inputs. Both themes were inspected; added captions and converted current ratings fit.
No production access, write, deploy, main push or integration occurred.

- Focused checks: 4 files / **27 tests passed** before mutation probes.
- Pure and real-database matrices cover 1/2/3 voted places, proper fill order, duplicates,
  exact rating threshold, no remaining qualifiers, source labels, hidden players, and ties.
- Existing database tests retain per-side quorum, home/away version parity, pre-reveal 404,
  future-marker refusal, guests, private/suspended/blocked filtering, and actual PNG/cache headers.
- Artwork parity still compares all six bundled shirts byte-for-byte with app sources.
- Mutation: disable rating fills → the one- and two-voted-place cases fail (got 1/2, expected 3).
- Mutation: omit current overall division → render check fails (expected `Current 7.3 / 10`).
  Both probes restored before the final checks.
- Final restored focused checks: **4/4 files, 27/27 tests passed**.
- Full workspace `pnpm typecheck`: passed.
- Full `pnpm test:release`: **412/412 files, 3,989/3,989 tests passed**, 150.78s;
  collection parity 412. Both mutation probes were restored before this run.
- `git diff --check`: passed before final checkpoint.

Commands:

```powershell
$env:pnpm_config_verify_deps_before_run = 'false'
pnpm exec vitest run apps/web/src/server/match/podium-card.test.ts apps/web/src/server/match/podium-card.database.test.ts apps/web/src/og/PodiumPoster.test.tsx apps/mobile/src/components/match/match-reveal-block.test.tsx
pnpm typecheck
pnpm test:release
git diff --check
```

This supersedes #244's original "no rating substitutes" rule and its overall 0–100 display;
the earlier evidence document is retained as historical provenance, not the current rule.
Old immutable snapshots may remain cached; this change publishes new current URLs, not a purge.
No installed-phone or deployed CDN behaviour is claimed by these local checks.

Next owner: Claude OG · medium — independently review #246, coordinate integration with
Third's #245 scale changes, and obtain owner publication authority before deployment.
