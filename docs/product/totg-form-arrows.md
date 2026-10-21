# Team of the Game form arrows, #340

Team of the Game now shows a small green ↑ or red ↓ beside its day score on either pitch style. Shape carries the direction as well as colour. The marker's accessibility label says above/below overall rating; the decorative glyph is hidden from accessibility to avoid duplicate announcements. The pitch palette uses bright arrow colours in both themes. A short legend identifies these as day scores. Equal, unknown and hidden values have no arrow.

## Comparison and history choice

The optional nullable wire field is `dayRanking[].formDirection: 'up' | 'down' | null`. No client calculation or additional request is needed. `teamOfTheGame` carries this field into `GameTeamPlayer` and `gameTeamPoints`. Old servers that omit it remain supported.

Comparison uses the unrounded **engine** value which feeds the overall rating: the recorded audit's `adjustedEngineScore` (robust median-clamped averaging and lateness already applied), otherwise saved `rating_history.match_score`, otherwise the legacy unrounded mean of engine ratings. It never compares the displayed number against overall. Four stars display as 80 but correspond to 86.75 engine points, giving UP against 83. An absolute difference of at most 0.5 is neutral.

The baseline is the existing saved `rating_history.before` for this user and match. That field represents the rating window excluding this match at settlement, as used by the existing movement audit. It is preferable to a later current profile rating, but is not a new immutable historical snapshot: existing attendance corrections can recompute it. If no saved row exists, the current `profiles.rating` is the documented legacy fallback. This change adds no migration and does not rewrite history.

The existing ratings query now left joins the unique user/match history row and the player's profile. Ranking still makes exactly **three queries**: received ratings (with these joins), day-rating preferences, and lateness audits. No per-player queries were added. Shared comparison executes within the existing candidate projection; the response adds only the direction, not engine inputs or baseline values. Hidden-score direction is null even for the score's owner. Team of the Game additionally withholds the hidden score itself.

The mock has a private optional history collection, cloned with fixture state. New reveals save the same engine input and rating-window-before calculation; legacy fixtures without history use current overall. These internals are not added to player/profile responses.

## Poster handoff to Codex New (#339)

Poster files and image/versioning code are untouched. `dayRankingForMatch` accepts an optional **last** argument after `now`: `ReadonlyMap<userId, { matchScore: number | null; overall: number | null }>`. Supply the adjusted engine input and saved before-rating, with current overall as fallback, from the poster's existing snapshot query. The current poster caller omits this context, so its form field stays null until #339 supplies it. The shared `teamOfTheGame` / `gameTeamPoints` already carry the redacted direction. Never derive direction from the displayed score. Preserve hidden-score suppression and bump the poster version in that separate change.

## Validation

- Focused command: `node node_modules/vitest/vitest.mjs run packages/shared/src/day-form.test.ts packages/shared/src/day-ranking.test.ts packages/shared/src/mock/robust-day-rating.test.ts apps/mobile/src/view-models/team-of-the-game.test.ts apps/mobile/src/components/match/team-of-the-game.test.tsx` (44 tests / 5 files passed).
- Database command: `node node_modules/vitest/vitest.mjs run apps/web/src/server/match/day-ranking.database.test.ts apps/web/src/server/parity/mock-server.database.test.ts --maxWorkers=2` (95 tests / 2 files passed). Disposable migrated PGlite/Postgres only. Tests include saved baseline versus a later current rating, legacy fallback, inclusive dead band, unqualified/hidden rows, query count, recorded lateness and real mock/server reveal parity.
- Affected shared/mobile `tsc --noEmit` and web `next typegen` plus `tsc --noEmit` passed. Fast suite: `node node_modules/vitest/vitest.mjs run --project=packages-fast --project=mobile-fast --project=web-fast --maxWorkers=4` (4,094 tests / 460 files passed). No full release or whole database suite was run.
- Real Expo web at 393px and DPR 3: light/dark × flat/angled screenshots in `assets/totg-form-arrows/`. Real Screen, TeamOfTheGame, pitch and shirt components use fictional data. The fixture includes displayed 80/UP, 88/DOWN, neutral 83 and a hidden viewer score. Browser assertions verify direction glyphs, accessible announcements, omission, marker bounds, no horizontal overflow and no page errors. This is an iPhone-like web check, not a physical iPhone test. The text fixture is retained for reproduction; temporary route and Metro edits were removed.

No new dependencies, native config, database schema, network endpoint or poster changes. No main merge or live activation performed.

Next owner: Claude OG for review; Codex New for the separate poster part. Required reasoning: high. Immediate next action: review the branch and iPhone visuals, run the merge gate, then consume the field for #339. Blocker or approval: separate confirmation before main publication/live activation; poster integration is separately owned.
